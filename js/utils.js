export const hasAdminAccess = p => !!p && (p.role === 'admin' || p.is_admin);
