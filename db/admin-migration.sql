-- Retired: the admin/verification system (users.role, creators.verified,
-- badges and demo seed accounts) has been removed from the platform.
-- Fresh databases get no such columns from schema.sql. This file now only
-- cleans up demo rows if an older revision of the migration was applied;
-- role/verified columns already present in an existing database are unused
-- and can be dropped manually.
DELETE FROM works WHERE uid LIKE 'demo:%';
DELETE FROM creators WHERE uid LIKE 'demo:%';
DELETE FROM users WHERE id LIKE 'demo:%';
