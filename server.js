const express = require('express');
const multer = require('multer');
const cors = require('cors');
const fs = require('fs'); 
const path = require('path'); 
const { Sequelize, DataTypes } = require('sequelize');
const bcrypt = require('bcrypt');
const sharp = require('sharp');
const crypto = require('crypto'); // Native crypto for dependency-free tokens

const app = express();
const PORT = process.env.PORT || 3000;

// ********************************************
// ***** Security & Config *****
// ********************************************
const DB_NAME = process.env.DB_NAME || 'my_database';
const DB_USER = process.env.DB_USER || 'my_user';
// RESTORED: Default password for local environment compatibility
const DB_PASSWORD = process.env.DB_PASSWORD || 'AURAlI1'; 
const DB_HOST = process.env.DB_HOST || 'localhost'; 

// JWT_SECRET should be set in environment. Fallback only for DEV.
const APP_SECRET = process.env.JWT_SECRET || 'aura-dev-secret-change-me-in-prod';
const NODE_ENV = process.env.NODE_ENV || 'development';

// --- Native Token Helper (Avoids adding jsonwebtoken dependency) ---
function signToken(payload) {
    const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto.createHmac('sha256', APP_SECRET).update(data).digest('base64url');
    return `${data}.${sig}`;
}

// Middleware: Authenticate Admin for Write Operations
function verifyAuth(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) return res.status(401).json({ error: 'Access Denied: No Token' });

    const [data, sig] = token.split('.');
    if (!data || !sig) return res.status(403).json({ error: 'Invalid Token Format' });

    const expectedSig = crypto.createHmac('sha256', APP_SECRET).update(data).digest('base64url');
    
    // Timing safe compare
    try {
        const a = Buffer.from(sig);
        const b = Buffer.from(expectedSig);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
            return res.status(403).json({ error: 'Invalid Token Signature' });
        }
        req.user = JSON.parse(Buffer.from(data, 'base64url').toString());
        next();
    } catch (e) {
        return res.status(403).json({ error: 'Token Validation Error' });
    }
}

// Middleware: Identify Visitor (Simulated TLS/Device Fingerprinting)
// Uses accessible headers to create a consistent ID for the session/device without login.
function identifyVisitor(req, res, next) {
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ua = req.headers['user-agent'] || 'unknown-agent';
    const lang = req.headers['accept-language'] || 'unknown-lang';
    
    // Generate a deterministic hash based on connection properties
    // In a real sci-fi scenario, this would analyze the TLS ClientHello packet.
    const fingerprintRaw = `${ip}|${ua}|${lang}`;
    const hash = crypto.createHash('sha256').update(fingerprintRaw).digest('hex');
    
    // Format as a "License Plate" or "Mac Address" style ID
    const shortId = hash.substring(0, 12).toUpperCase().match(/.{1,4}/g).join('-');
    
    req.visitorId = shortId;
    console.log(`[ACCESS] Visitor identified via Digital Fingerprint: ${shortId}`);
    next();
}

// ********************************************
// ***** Database Configuration *****
// ********************************************

const sequelize = new Sequelize(DB_NAME, DB_USER, DB_PASSWORD, {
    host: DB_HOST,
    dialect: 'mysql', 
    logging: false,
    pool: {
        max: 15,
        min: 2,
        acquire: 30000, 
        idle: 10000
    },
    dialectOptions: {
        connectTimeout: 20000,
        supportBigNumbers: true,
        bigNumberStrings: true
    }
});

// ********************************************
// ***** Relational Models *****
// ********************************************

const Scene = sequelize.define('Scene', {
    id: { type: DataTypes.STRING, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.TEXT },
    imageData: { type: DataTypes.TEXT('long') },
    thumbnailData: { type: DataTypes.TEXT('long') },
    thumb1x: { type: DataTypes.STRING },
    thumb2x: { type: DataTypes.STRING },
    marked: { type: DataTypes.BOOLEAN, defaultValue: false },
    northOffset: { type: DataTypes.FLOAT, defaultValue: 0 },
    captureTime: { type: DataTypes.DATE },
    lat: { type: DataTypes.FLOAT, allowNull: true },
    lng: { type: DataTypes.FLOAT, allowNull: true },
    altitude: { type: DataTypes.FLOAT, allowNull: true },
    isHome: { type: DataTypes.BOOLEAN, defaultValue: false }
}, { tableName: 'scenes', timestamps: true });

const Hotspot = sequelize.define('Hotspot', {
    id: { type: DataTypes.STRING, primaryKey: true },
    x: { type: DataTypes.FLOAT, allowNull: false },
    y: { type: DataTypes.FLOAT, allowNull: false },
    z: { type: DataTypes.FLOAT, allowNull: false },
    label: { type: DataTypes.STRING },
    variant: { type: DataTypes.STRING },
    targetSceneId: { type: DataTypes.STRING, allowNull: true }
}, { tableName: 'hotspots', timestamps: true });

const SceneVariant = sequelize.define('SceneVariant', {
    id: { type: DataTypes.STRING, primaryKey: true },
    label: { type: DataTypes.STRING },
    imageData: { type: DataTypes.TEXT('long') },
    thumbnailData: { type: DataTypes.TEXT('long') },
    thumb1x: { type: DataTypes.STRING },
    thumb2x: { type: DataTypes.STRING },
    captureTime: { type: DataTypes.DATE }
}, { tableName: 'scene_variants', timestamps: true });

const User = sequelize.define('User', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    username: { type: DataTypes.STRING, allowNull: false, unique: true },
    password_hash: { type: DataTypes.STRING, allowNull: false }
}, { tableName: 'users', timestamps: true });

Scene.hasMany(Hotspot, { foreignKey: 'sourceSceneId', as: 'hotspots', onDelete: 'CASCADE' });
Hotspot.belongsTo(Scene, { foreignKey: 'sourceSceneId' });
Scene.hasMany(SceneVariant, { foreignKey: 'sceneId', as: 'variants', onDelete: 'CASCADE' });
SceneVariant.belongsTo(Scene, { foreignKey: 'sceneId' });

// ********************************************
// ***** Initialization Logic *****
// ********************************************

const UPLOADS_DIR = path.join(__dirname, 'uploads');
const THUMBS_DIR = path.join(UPLOADS_DIR, 'thumbs');

function ensureDirectories() {
    [UPLOADS_DIR, THUMBS_DIR].forEach(dir => {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    });
}

// SECURITY FIX: Removed insecure default password reset
async function seedDatabase() {
    try {
        const count = await User.count();
        if (count === 0) {
            console.log('----------------------------------------------------');
            console.log('[System] NOTICE: No Admin Account Detected.');
            console.log('[System] Waiting for First-Time Setup via Web Interface.');
            console.log('----------------------------------------------------');
        } else {
             console.log('[System] Security Check: Admin account present.');
        }
    } catch (error) {
        console.error('[System] Account check failed:', error);
    }
}

async function connectWithRetry(retries = 5, delay = 5000) {
    for (let i = 0; i < retries; i++) {
        try {
            await sequelize.authenticate();
            console.log('[System] Database connection established.');
            
            // SECURITY FIX: Removed automatic DROP TABLE logic. 
            // Using sync({ alter: true }) attempts to update schema non-destructively.
            // If this fails, the administrator must resolve schema conflicts manually.
            try {
                await sequelize.sync({ alter: true });
            } catch (syncErr) {
                console.error('[System] CRITICAL: Database Schema Sync Failed.');
                console.error(`         Reason: ${syncErr.message}`);
                console.error('         Automatic table destruction has been disabled for security.');
                console.error('         Please resolve schema conflicts manually in your database.');
                throw syncErr; // Break out to the outer catch block
            }

            await seedDatabase();
            return true;
        } catch (err) {
            // Logic to create DB if it doesn't exist (Error 1049) is generally safe to keep
            if (err.original && err.original.errno === 1049) {
                console.warn(`[System] Database '${DB_NAME}' not found. Attempting to create...`);
                try {
                    const rootSeq = new Sequelize('', DB_USER, DB_PASSWORD, {
                        host: DB_HOST, dialect: 'mysql', logging: false
                    });
                    await rootSeq.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\`;`);
                    await rootSeq.close();
                    // Retry immediately
                    i = -1; continue;
                } catch (createErr) {
                    console.error('[System] Failed to create database:', createErr.message);
                }
            }

            console.error(`[System] Connection failed (${i + 1}/${retries}): ${err.message}`);
            if (i < retries - 1) await new Promise(res => setTimeout(res, delay));
        }
    }
    return false;
}

// ********************************************
// ***** Express Configuration *****
// ********************************************

app.use(cors());
// SECURITY: Reduced limit from 500mb to 50mb. 
// Large file uploads should rely on Multer (streams), not JSON body.
app.use(express.json({ limit: '50mb' })); 
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// SECURITY FIX: Secure Static Asset Serving (Hardened)
// Add headers to prevent MIME sniffing and script execution in upload directory.
const staticOptions = {
    setHeaders: (res, path, stat) => {
        res.set('X-Content-Type-Options', 'nosniff');
        res.set('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; sandbox");
        res.set('X-Frame-Options', 'DENY');
    }
};
app.use('/uploads', express.static(UPLOADS_DIR, staticOptions));

// --- NEW: SERVE FRONTEND STATIC FILES ---
// Serve the built React files from the 'dist' directory
app.use(express.static(path.join(__dirname, 'dist')));

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const now = new Date();
    const subDir = path.join(now.getFullYear().toString(), (now.getMonth() + 1).toString().padStart(2, '0'), now.getDate().toString().padStart(2, '0'));
    const finalDir = path.join(UPLOADS_DIR, subDir);
    if (!fs.existsSync(finalDir)) fs.mkdirSync(finalDir, { recursive: true });
    cb(null, finalDir);
  },
  filename: (req, file, cb) => {
    // Basic sanitization
    const ext = path.extname(file.originalname);
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + ext);
  }
});

// SECURITY: Strict File Filter (Extension & MIME)
const fileFilter = (req, file, cb) => {
    // Whitelist only safe image formats
    const allowedTypes = /jpeg|jpg|png|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (extname && mimetype) {
        return cb(null, true);
    } else {
        cb(new Error('Security Policy: Only image files (JPG, PNG, WEBP) are allowed.'));
    }
};

const upload = multer({ 
    storage: storage, 
    limits: { fileSize: 500 * 1024 * 1024 }, // 500MB
    fileFilter: fileFilter
});

// SECURITY: Helper to check Magic Numbers (Hex Signature)
const checkFileSignature = async (filepath) => {
    let handle;
    try {
        handle = await fs.promises.open(filepath, 'r');
        const buffer = Buffer.alloc(12);
        await handle.read(buffer, 0, 12, 0);
        
        const hex = buffer.toString('hex').toUpperCase();
        
        // JPEG (FF D8 FF)
        if (hex.startsWith('FFD8FF')) return true;
        
        // PNG (89 50 4E 47 0D 0A 1A 0A)
        if (hex.startsWith('89504E470D0A1A0A')) return true;
        
        // WebP (RIFF .... WEBP) -> 52 49 46 46 ... ... ... ... 57 45 42 50
        if (hex.startsWith('52494646') && hex.substring(16, 24) === '57454250') return true;
        
        return false;
    } catch (e) {
        console.error('[Security] Failed to read file signature:', e);
        return false;
    } finally {
        if (handle) await handle.close();
    }
};

// ********************************************
// ***** API Routes *****
// ********************************************

// 1. GET All Scenes (Public for Viewers - Uses Fingerprinting)
app.get('/api/scenes', identifyVisitor, async (req, res) => {
    try {
        const scenes = await Scene.findAll({
            include: [
                { model: Hotspot, as: 'hotspots' },
                { model: SceneVariant, as: 'variants' }
            ]
        });

        const formattedScenes = scenes.map(s => {
            const json = s.toJSON();
            if (json.lat !== null && json.lat !== undefined) {
                json.location = { lat: json.lat, lng: json.lng, altitude: json.altitude };
            }
            delete json.lat; delete json.lng; delete json.altitude;
            if (json.thumb1x && json.thumb2x) {
                json.thumbnails = { thumb1x: json.thumb1x, thumb2x: json.thumb2x };
            }
            json.hotspots = json.hotspots.map(h => ({
                id: h.id,
                targetSceneId: h.targetSceneId,
                label: h.label,
                variant: h.variant,
                position: { x: h.x, y: h.y, z: h.z }
            }));
            json.variants = json.variants.map(v => {
                const vJson = { ...v };
                if (vJson.thumb1x && vJson.thumb2x) {
                    vJson.thumbnails = { thumb1x: vJson.thumb1x, thumb2x: vJson.thumb2x };
                }
                return vJson;
            });
            return json;
        });

        const homeScene = scenes.find(s => s.isHome);
        const homeSceneId = homeScene ? homeScene.id : (scenes.length > 0 ? scenes[0].id : null);
        
        // CHECK SYSTEM INITIALIZATION STATUS
        const userCount = await User.count();

        // Return scenes + the generated visitor fingerprint + init status
        res.json({ 
            scenes: formattedScenes, 
            homeSceneId,
            visitorId: req.visitorId,
            initialized: userCount > 0
        });
    } catch (err) {
        console.error("Load Scenes Error:", err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// 2. POST Save All Scenes (Protected - REQUIRES LOGIN)
app.post('/api/scenes', verifyAuth, async (req, res) => {
    const transaction = await sequelize.transaction();
    try {
        const { scenes, homeSceneId } = req.body;
        
        // Validation: Ensure scenes is array
        if (!Array.isArray(scenes)) {
            await transaction.rollback();
            return res.status(400).json({ error: 'Invalid data format' });
        }

        const incomingIds = scenes.map(s => s.id);
        await Scene.destroy({ 
            where: { id: { [Sequelize.Op.notIn]: incomingIds } }, 
            transaction 
        });

        for (const sData of scenes) {
            const scenePayload = {
                id: sData.id,
                name: sData.name || 'Untitled',
                description: sData.description,
                imageData: sData.imageData,
                thumbnailData: sData.thumbnailData,
                thumb1x: sData.thumbnails?.thumb1x,
                thumb2x: sData.thumbnails?.thumb2x,
                marked: !!sData.marked,
                northOffset: parseFloat(sData.northOffset) || 0,
                captureTime: sData.captureTime,
                lat: sData.location?.lat,
                lng: sData.location?.lng,
                altitude: sData.location?.altitude,
                isHome: sData.id === homeSceneId
            };

            await Scene.upsert(scenePayload, { transaction });

            await Hotspot.destroy({ where: { sourceSceneId: sData.id }, transaction });
            if (sData.hotspots && Array.isArray(sData.hotspots)) {
                const hotspotPayloads = sData.hotspots.map(h => ({
                    id: h.id,
                    sourceSceneId: sData.id,
                    targetSceneId: h.targetSceneId,
                    x: h.position.x || 0,
                    y: h.position.y || 0,
                    z: h.position.z || 0,
                    label: h.label,
                    variant: h.variant
                }));
                await Hotspot.bulkCreate(hotspotPayloads, { transaction });
            }

            await SceneVariant.destroy({ where: { sceneId: sData.id }, transaction });
            if (sData.variants && Array.isArray(sData.variants)) {
                const variantPayloads = sData.variants.map(v => ({
                    id: v.id,
                    sceneId: sData.id,
                    label: v.label,
                    imageData: v.imageData,
                    thumbnailData: v.thumbnailData,
                    thumb1x: v.thumbnails?.thumb1x,
                    thumb2x: v.thumbnails?.thumb2x,
                    captureTime: v.captureTime
                }));
                await SceneVariant.bulkCreate(variantPayloads, { transaction });
            }
        }

        await transaction.commit();
        res.json({ success: true });
    } catch (err) {
        await transaction.rollback();
        console.error('Save Scenes Error:', err);
        res.status(500).json({ error: 'Save failed' });
    }
});

// 3. Upload Endpoint (Protected - REQUIRES LOGIN)
app.post('/api/upload', verifyAuth, (req, res) => {
    // Manually call upload to handle Filter errors specifically
    const uploader = upload.single('file');

    uploader(req, res, async (err) => {
        // 1. Handle Multer/Filter Errors
        if (err instanceof multer.MulterError) {
             return res.status(400).json({ error: `Upload Error: ${err.message}` });
        } else if (err) {
             return res.status(400).json({ error: err.message });
        }

        if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

        const fileName = req.file.filename;
        const nameOnly = path.parse(fileName).name;
        const fullPath = req.file.path;

        try {
            // 2. Validate Magic Numbers (Content Content Check)
            const isValidSignature = await checkFileSignature(fullPath);
            if (!isValidSignature) {
                await fs.promises.unlink(fullPath); // Delete malformed file
                console.warn(`[SECURITY] Blocked file upload with invalid signature: ${req.file.originalname}`);
                return res.status(400).json({ error: 'Security Error: File signature mismatch. Upload rejected.' });
            }

            // 3. Deep Validation using Sharp
            // This ensures the image isn't just a valid header but a parsable image
            try {
                await sharp(fullPath).metadata();
            } catch (imgErr) {
                await fs.promises.unlink(fullPath);
                console.warn(`[SECURITY] Blocked corrupt image: ${req.file.originalname}`);
                return res.status(400).json({ error: 'Security Error: Corrupt or malformed image data.' });
            }

            const relativePath = path.relative(UPLOADS_DIR, fullPath);
            const urlPath = relativePath.split(path.sep).join('/');
            const relativeDir = path.dirname(relativePath);
            const targetThumbDir = path.join(THUMBS_DIR, relativeDir);

            if (!fs.existsSync(targetThumbDir)) fs.mkdirSync(targetThumbDir, { recursive: true });

            const thumb1xName = `${nameOnly}_1x.webp`;
            await sharp(fullPath).resize(400).webp({ quality: 80 }).toFile(path.join(targetThumbDir, thumb1xName));

            const thumb2xName = `${nameOnly}_2x.webp`;
            await sharp(fullPath).resize(800).webp({ quality: 75 }).toFile(path.join(targetThumbDir, thumb2xName));

            const thumbUrlBase = path.join('thumbs', relativeDir).split(path.sep).join('/');

            res.json({ 
                success: true, 
                url: `/uploads/${urlPath}`,
                thumb1x: `/uploads/${thumbUrlBase}/${thumb1xName}`,
                thumb2x: `/uploads/${thumbUrlBase}/${thumb2xName}`
            });
        } catch (serverErr) {
            console.error('Thumbnail Generation Failed / Server Error:', serverErr);
            // Attempt cleanup
            if (fs.existsSync(fullPath)) {
                try { await fs.promises.unlink(fullPath); } catch(e) {}
            }
            res.status(500).json({ error: 'Internal Server Error during file processing.' });
        }
    });
});

// 4. Auth Routes

// NEW: Setup Endpoint (Initialization)
app.post('/api/setup', async (req, res) => {
    try {
        const count = await User.count();
        if (count > 0) {
            return res.status(403).json({ error: 'System already initialized. Setup disabled.' });
        }
        
        const { username, password } = req.body;
        
        // Enforce basic password strength
        if (!username || !password || password.length < 8) {
            return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
        }
        
        const hash = await bcrypt.hash(password, 10);
        await User.create({ username, password_hash: hash });
        
        console.log(`[AUTH] System Initialized by Root User: ${username}`);
        
        // Auto-login the creator
        const user = await User.findOne({ where: { username } });
        const token = signToken({ id: user.id, username: user.username });
        
        res.json({ success: true, token, userId: user.id });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Initialization failed.' });
    }
});

app.post('/api/register', async (req, res) => {
    // Registration disabled for security audit unless implemented with admin check
    res.status(403).json({ error: 'Registration disabled by security policy' });
});

app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const user = await User.findOne({ where: { username } });
        if (!user) return res.status(401).json({ error: 'Invalid user' });
        
        const isMatch = await bcrypt.compare(password, user.password_hash);
        if (isMatch) {
            // LOGIC CHANGE: Log successful admin login
            console.log(`[AUTH] Admin login successful: ${username}`);
            
            // Issue Token
            const token = signToken({ id: user.id, username: user.username });
            res.json({ success: true, token, userId: user.id });
        }
        else {
            res.status(401).json({ error: 'Invalid password' });
        }
    } catch (err) { res.status(500).json({ error: 'Login failed' }); }
});

// --- NEW: CATCH-ALL ROUTE FOR REACT SPA ---
// Handles client-side routing by returning index.html for unknown paths
// Switched to app.use to completely bypass path-to-regexp parsing issues with wildcards
app.use((req, res, next) => {
    // Only serve index.html for GET requests that are NOT API calls
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
        res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    } else {
        next(); // Let Express handle 404 for API or non-GET
    }
});

async function start() {
    ensureDirectories();
    const isConnected = await connectWithRetry();
    if (isConnected) {
        app.listen(PORT, '0.0.0.0', () => { 
            console.log(`[AURA] Backend Service Running on port ${PORT}`);
        });
    } else {
        process.exit(1);
    }
}

start();