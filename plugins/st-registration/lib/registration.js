/**
 * Registration module - handles invite codes and user registration
 */
import crypto from 'node:crypto';
import { getSettings, saveSettings, getInviteCodes, saveInviteCodes } from './storage.js';

// Import SillyTavern user functions (these are available globally when plugin loads)
let stUserFunctions = null;

/**
 * Generate a random invite code
 * @param {number} length
 * @returns {string}
 */
function generateCode(length = 8) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Exclude similar chars
    let code = '';
    for (let i = 0; i < length; i++) {
        code += chars[crypto.randomInt(chars.length)];
    }
    return code;
}

/**
 * Validate an invite code
 * @param {string} code
 * @returns {{valid: boolean, error?: string, codeData?: object}}
 */
export function validateInviteCode(code) {
    const settings = getSettings();
    
    if (!settings.requireInviteCode) {
        return { valid: true };
    }
    
    if (!code) {
        return { valid: false, error: 'Invite code is required' };
    }
    
    const codes = getInviteCodes();
    const codeData = codes.find(c => c.code === code.toUpperCase());
    
    if (!codeData) {
        return { valid: false, error: 'Invalid invite code' };
    }
    
    // Check expiry
    if (codeData.expiresAt > 0 && Date.now() > codeData.expiresAt) {
        return { valid: false, error: 'Invite code has expired' };
    }
    
    // Check usage limit
    if (codeData.maxUses > 0 && codeData.usedCount >= codeData.maxUses) {
        return { valid: false, error: 'Invite code has reached maximum uses' };
    }
    
    return { valid: true, codeData };
}

/**
 * Mark an invite code as used
 * @param {string} code
 * @param {string} userHandle
 */
function useInviteCode(code, userHandle) {
    const codes = getInviteCodes();
    const codeData = codes.find(c => c.code === code.toUpperCase());
    
    if (codeData) {
        codeData.usedCount = (codeData.usedCount || 0) + 1;
        codeData.usedBy = codeData.usedBy || [];
        codeData.usedBy.push({
            handle: userHandle,
            usedAt: Date.now()
        });
        saveInviteCodes(codes);
    }
}

/**
 * Setup public routes (no auth required)
 * @param {import('express').Router} router
 */
export function setupPublicRoutes(router) {
    // Check if registration is enabled
    router.get('/enabled', (req, res) => {
        const settings = getSettings();
        res.json({
            enabled: settings.enabled,
            requireInviteCode: settings.requireInviteCode
        });
    });
    
    // Verify invite code
    router.post('/verify-code', (req, res) => {
        const { code } = req.body;
        const result = validateInviteCode(code);
        
        if (result.valid) {
            res.json({ valid: true });
        } else {
            res.status(400).json({ valid: false, error: result.error });
        }
    });
    
    // Register new user
    router.post('/register', async (req, res) => {
        try {
            const settings = getSettings();
            
            if (!settings.enabled) {
                return res.status(403).json({ error: 'Registration is disabled' });
            }
            
            const { inviteCode, handle, name, password } = req.body;
            
            // Validate invite code
            const codeResult = validateInviteCode(inviteCode);
            if (!codeResult.valid) {
                return res.status(400).json({ error: codeResult.error });
            }
            
            // Validate required fields
            if (!handle || !name) {
                return res.status(400).json({ error: 'Handle and name are required' });
            }
            
            // Validate handle format (lowercase alphanumeric, hyphens, underscores)
            const handleRegex = /^[a-z0-9_-]+$/;
            const normalizedHandle = handle.toLowerCase().trim().replace(/\s+/g, '-');
            
            if (!handleRegex.test(normalizedHandle)) {
                return res.status(400).json({ 
                    error: 'Handle can only contain lowercase letters, numbers, hyphens, and underscores' 
                });
            }
            
            // Try to create user using SillyTavern's user system
            // We need to access the storage module that ST uses
            try {
                const storage = await import('node-persist');
                const KEY_PREFIX = 'user:';
                
                // Check if user already exists
                const existingUser = await storage.default.getItem(`${KEY_PREFIX}${normalizedHandle}`);
                if (existingUser) {
                    return res.status(409).json({ error: 'User with this handle already exists' });
                }
                
                // Create password hash if provided
                let passwordHash = '';
                let salt = '';
                if (password) {
                    salt = crypto.randomBytes(16).toString('base64');
                    passwordHash = crypto.scryptSync(password.normalize(), salt, 64).toString('base64');
                }
                
                // Create new user
                const newUser = {
                    handle: normalizedHandle,
                    name: name.trim(),
                    created: Date.now(),
                    password: passwordHash,
                    salt: salt,
                    admin: false,
                    enabled: true
                };
                
                await storage.default.setItem(`${KEY_PREFIX}${normalizedHandle}`, newUser);
                
                // Mark invite code as used
                if (inviteCode) {
                    useInviteCode(inviteCode, normalizedHandle);
                }
                
                console.log(`[st-registration] New user registered: ${normalizedHandle}`);
                
                res.json({ 
                    success: true, 
                    handle: normalizedHandle,
                    message: 'Registration successful! You can now login.'
                });
                
            } catch (storageError) {
                console.error('[st-registration] Storage error:', storageError);
                return res.status(500).json({ error: 'Failed to create user account' });
            }
            
        } catch (error) {
            console.error('[st-registration] Registration error:', error);
            res.status(500).json({ error: 'Registration failed' });
        }
    });
}

/**
 * Setup admin routes (requires auth + admin)
 * @param {import('express').Router} router
 */
export function setupAdminRoutes(router) {
    // Middleware to check admin
    const requireAdmin = (req, res, next) => {
        if (!req.user || !req.user.profile || !req.user.profile.admin) {
            return res.status(403).json({ error: 'Admin access required' });
        }
        next();
    };
    
    // Get settings
    router.get('/settings', requireAdmin, (req, res) => {
        res.json(getSettings());
    });
    
    // Update settings
    router.post('/settings', requireAdmin, (req, res) => {
        const currentSettings = getSettings();
        const newSettings = { ...currentSettings, ...req.body };
        saveSettings(newSettings);
        res.json(newSettings);
    });
    
    // Get all invite codes
    router.get('/codes', requireAdmin, (req, res) => {
        const codes = getInviteCodes();
        res.json(codes);
    });
    
    // Create new invite code
    router.post('/codes', requireAdmin, (req, res) => {
        const { expiresIn, maxUses, note } = req.body;
        
        const code = generateCode();
        const now = Date.now();
        
        const newCode = {
            code,
            createdAt: now,
            expiresAt: expiresIn > 0 ? now + (expiresIn * 1000) : -1, // -1 = never expires
            maxUses: maxUses || -1, // -1 = unlimited
            usedCount: 0,
            usedBy: [],
            createdBy: req.user?.profile?.handle || 'unknown',
            note: note || ''
        };
        
        const codes = getInviteCodes();
        codes.push(newCode);
        saveInviteCodes(codes);
        
        console.log(`[st-registration] New invite code created: ${code}`);
        res.json(newCode);
    });
    
    // Delete invite code
    router.delete('/codes/:code', requireAdmin, (req, res) => {
        const codes = getInviteCodes();
        const index = codes.findIndex(c => c.code === req.params.code.toUpperCase());
        
        if (index === -1) {
            return res.status(404).json({ error: 'Invite code not found' });
        }
        
        codes.splice(index, 1);
        saveInviteCodes(codes);
        
        console.log(`[st-registration] Invite code deleted: ${req.params.code}`);
        res.json({ success: true });
    });
}
