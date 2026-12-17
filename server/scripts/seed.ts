import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.ts';
import { Task } from '../models/Task.ts';
import { User } from '../models/User.ts';
import { ensureDefaultRolesAndPermissions } from '../utils/bootstrap.ts';
import { hashPassword, validatePasswordStrength } from '../utils/crypto.ts';

async function runSeed() {
  const connected = await connectDB();
  if (!connected) {
    console.error('[Seed] Failed to connect. Ensure MONGODB_URI is configured in your environment.');
    process.exit(1);
  }

  console.log('[Seed] Initializing default RBAC roles and permissions...');
  const { permissionsByKey, rolesBySlug } = await ensureDefaultRolesAndPermissions();
  console.log(`[Seed] Verified ${permissionsByKey.size} permissions and ${rolesBySlug.size} roles.`);

  const adminEmail = (process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD || '';

  if (adminEmail && adminPassword) {
    const strength = validatePasswordStrength(adminPassword);
    if (!strength.valid) {
      console.error(`[Seed] INITIAL_ADMIN_PASSWORD rejected: ${strength.reason}`);
      process.exit(1);
    }

    const adminRole = rolesBySlug.get('ADMIN');
    if (adminRole) {
      const existingAdmin = await User.findOne({ email: adminEmail });
      if (!existingAdmin) {
        await User.create({
          name: 'System Administrator',
          email: adminEmail,
          passwordHash: await hashPassword(adminPassword),
          role: adminRole._id,
          status: 'active',
          department: 'Security & Governance',
          jobTitle: 'Principal Administrator',
        });
        console.log(`[Seed] Created initial administrator account for ${adminEmail}`);
      } else {
        console.log(`[Seed] Administrator ${adminEmail} already exists, skipping.`);
      }
    }
  } else {
    console.log(
      '[Seed] INITIAL_ADMIN_EMAIL/INITIAL_ADMIN_PASSWORD not provided. Use the first-run claim UI to create your administrator account securely.'
    );
  }

  if (process.env.SEED_DEMO_USERS === 'true') {
    const demoPassword = process.env.DEMO_USER_PASSWORD || '';
    const strength = validatePasswordStrength(demoPassword);
    if (!strength.valid) {
      console.error(`[Seed] SEED_DEMO_USERS=true requires a strong DEMO_USER_PASSWORD: ${strength.reason}`);
      process.exit(1);
    }

    const managerRole = rolesBySlug.get('MANAGER');
    const userRole = rolesBySlug.get('USER');
    const passwordHash = await hashPassword(demoPassword);

    if (managerRole && userRole) {
      let manager = await User.findOne({ email: 'maya.lin@accesspro360.demo' });
      if (!manager) {
        manager = await User.create({
          name: 'Maya Lin',
          email: 'maya.lin@accesspro360.demo',
          passwordHash,
          role: managerRole._id,
          status: 'active',
          department: 'Platform Engineering',
          jobTitle: 'Engineering Manager',
        });
      }

      const demoMembers = [
        {
          name: 'Daniel Rivera',
          email: 'daniel.rivera@accesspro360.demo',
          department: 'Platform Engineering',
          jobTitle: 'Senior Security Analyst',
        },
        {
          name: 'Priya Nair',
          email: 'priya.nair@accesspro360.demo',
          department: 'Platform Engineering',
          jobTitle: 'Compliance Specialist',
        },
      ];

      for (const member of demoMembers) {
        let userDoc = await User.findOne({ email: member.email });
        if (!userDoc) {
          userDoc = await User.create({
            ...member,
            passwordHash,
            role: userRole._id,
            status: 'active',
            managerId: manager._id,
          });
        }

        const existingTaskCount = await Task.countDocuments({ assignedTo: userDoc._id });
        if (existingTaskCount === 0) {
          await Task.create({
            title: `Quarterly Access Review — ${member.jobTitle}`,
            description: 'Verify role privileges and close inactive service accounts for the current quarter.',
            status: 'in_progress',
            priority: 'high',
            assignedTo: userDoc._id,
            createdBy: manager._id,
            teamManagerId: manager._id,
            progressPercent: 45,
            dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          });
        }
      }
      console.log('[Seed] Provisioned sample manager, team members, and tasks.');
    }
  }

  await mongoose.disconnect();
  console.log('[Seed] Complete.');
}

runSeed().catch((err) => {
  console.error('[Seed] Error:', err);
  process.exit(1);
});
