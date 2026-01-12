/**
 * Monitoring module - lightweight load monitoring
 */
import os from 'node:os';

// Store request stats
let requestStats = {
    total: 0,
    last1min: [],
    last1hour: []
};

// CPU usage tracking
let lastCpuUsage = process.cpuUsage();
let lastCpuTime = Date.now();

/**
 * Get current CPU usage percentage
 * @returns {number}
 */
function getCpuUsage() {
    const currentCpuUsage = process.cpuUsage(lastCpuUsage);
    const currentTime = Date.now();
    const elapsedMs = currentTime - lastCpuTime;
    
    // Calculate CPU percentage
    const userPercent = (currentCpuUsage.user / 1000) / elapsedMs * 100;
    const systemPercent = (currentCpuUsage.system / 1000) / elapsedMs * 100;
    
    // Update for next call
    lastCpuUsage = process.cpuUsage();
    lastCpuTime = Date.now();
    
    return Math.min(100, Math.round((userPercent + systemPercent) * 100) / 100);
}

/**
 * Get memory usage info
 * @returns {object}
 */
function getMemoryUsage() {
    const memUsage = process.memoryUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    
    return {
        heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024 * 100) / 100,
        heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024 * 100) / 100,
        rss: Math.round(memUsage.rss / 1024 / 1024 * 100) / 100,
        external: Math.round(memUsage.external / 1024 / 1024 * 100) / 100,
        systemTotal: Math.round(totalMem / 1024 / 1024),
        systemFree: Math.round(freeMem / 1024 / 1024),
        systemUsedPercent: Math.round((1 - freeMem / totalMem) * 10000) / 100
    };
}

/**
 * Get system info
 * @returns {object}
 */
function getSystemInfo() {
    return {
        platform: os.platform(),
        arch: os.arch(),
        nodeVersion: process.version,
        uptime: Math.round(process.uptime()),
        hostname: os.hostname(),
        cpuCount: os.cpus().length,
        loadAvg: os.loadavg().map(l => Math.round(l * 100) / 100)
    };
}

/**
 * Get current monitoring stats
 * @returns {object}
 */
export function getStats() {
    return {
        cpu: getCpuUsage(),
        memory: getMemoryUsage(),
        system: getSystemInfo(),
        timestamp: Date.now()
    };
}

/**
 * Setup monitoring routes
 * @param {import('express').Router} router
 */
export function setupMonitoringRoutes(router) {
    // Middleware to check admin
    const requireAdmin = (req, res, next) => {
        if (!req.user || !req.user.profile || !req.user.profile.admin) {
            return res.status(403).json({ error: 'Admin access required' });
        }
        next();
    };
    
    // Get current stats
    router.get('/monitoring', requireAdmin, (req, res) => {
        res.json(getStats());
    });
    
    // Get monitoring summary
    router.get('/monitoring/summary', requireAdmin, (req, res) => {
        const stats = getStats();
        res.json({
            cpu: stats.cpu,
            memoryMB: stats.memory.rss,
            memoryPercent: stats.memory.systemUsedPercent,
            uptime: stats.system.uptime,
            uptimeFormatted: formatUptime(stats.system.uptime),
            timestamp: stats.timestamp
        });
    });
}

/**
 * Format uptime in human readable format
 * @param {number} seconds
 * @returns {string}
 */
function formatUptime(seconds) {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    
    const parts = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0) parts.push(`${minutes}m`);
    parts.push(`${secs}s`);
    
    return parts.join(' ');
}
