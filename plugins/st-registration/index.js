/**
 * SillyTavern Registration Plugin
 * Adds user registration with invite codes and load monitoring
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const info = {
    id: 'st-registration',
    name: 'User Registration System',
    description: 'Adds user registration with invite codes and load monitoring'
};

/**
 * Initialize the plugin
 * @param {express.Router} router - Private router (requires auth)
 * @param {express.Router} publicRouter - Public router (no auth required)
 */
export async function init(router, publicRouter) {
    console.log('[st-registration] Initializing plugin...');
    
    // Import sub-modules
    const { setupPublicRoutes, setupAdminRoutes } = await import('./lib/registration.js');
    const { setupMonitoringRoutes } = await import('./lib/monitoring.js');
    
    // Setup public routes (no auth required)
    // Available at /api/plugins-public/st-registration/*
    setupPublicRoutes(publicRouter);
    
    // Serve static files for registration page
    publicRouter.use('/static', express.static(path.join(__dirname, 'public')));
    
    // Setup private routes (requires auth)
    // Available at /api/plugins/st-registration/*
    setupAdminRoutes(router);
    setupMonitoringRoutes(router);
    
    // Serve admin panel static files
    router.use('/admin', express.static(path.join(__dirname, 'admin')));
    
    console.log('[st-registration] Plugin initialized successfully');
    console.log('[st-registration] Registration page: /api/plugins-public/st-registration/static/register.html');
    console.log('[st-registration] Admin panel: /api/plugins/st-registration/admin/panel.html');
}

export async function exit() {
    console.log('[st-registration] Plugin cleanup complete');
}
