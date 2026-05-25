import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
try {
  const users = await p.$queryRawUnsafe(`SELECT u.id, u.email, STRING_AGG(DISTINCT r.code, ',') AS roles, s.id AS seller_id
FROM users u
LEFT JOIN user_roles ur ON ur.user_id = u.id
LEFT JOIN roles r ON r.id = ur.role_id
LEFT JOIN sellers s ON s.owner_user_id = u.id AND s.status = 'ACTIVE'
GROUP BY u.id, u.email, s.id`);
  for (const u of users) {
    console.log(u.id, u.email, u.roles || 'none', u.seller_id || 'none');
  }
} finally {
  await p.$disconnect();
}
