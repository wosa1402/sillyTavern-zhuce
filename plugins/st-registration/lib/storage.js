/**
 * Simple file-based storage for the registration plugin
 * Uses JSON files in the plugin's data directory
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

/**
 * Get the path to a data file
 * @param {string} filename
 * @returns {string}
 */
function getDataPath(filename) {
    return path.join(DATA_DIR, filename);
}

/**
 * Read data from a JSON file
 * @param {string} filename
 * @param {any} defaultValue
 * @returns {any}
 */
export function readData(filename, defaultValue = null) {
    const filePath = getDataPath(filename);
    try {
        if (fs.existsSync(filePath)) {
            const content = fs.readFileSync(filePath, 'utf8');
            return JSON.parse(content);
        }
    } catch (error) {
        console.error(`[st-registration] Error reading ${filename}:`, error.message);
    }
    return defaultValue;
}

/**
 * Write data to a JSON file
 * @param {string} filename
 * @param {any} data
 */
export function writeData(filename, data) {
    const filePath = getDataPath(filename);
    try {
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    } catch (error) {
        console.error(`[st-registration] Error writing ${filename}:`, error.message);
    }
}

/**
 * Get plugin settings
 * @returns {object}
 */
export function getSettings() {
    return readData('settings.json', {
        enabled: true,
        requireInviteCode: true,
        allowPasswordless: false
    });
}

/**
 * Save plugin settings
 * @param {object} settings
 */
export function saveSettings(settings) {
    writeData('settings.json', settings);
}

/**
 * Get all invite codes
 * @returns {object[]}
 */
export function getInviteCodes() {
    return readData('invite-codes.json', []);
}

/**
 * Save invite codes
 * @param {object[]} codes
 */
export function saveInviteCodes(codes) {
    writeData('invite-codes.json', codes);
}
