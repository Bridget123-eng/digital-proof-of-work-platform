// Must be imported FIRST in every test file (sets env before app modules read it).
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-0123456789";
process.env.ADMIN_EMAILS = "";
delete process.env.AI_ENABLED;
