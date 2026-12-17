import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { AuditLog } from '../models/AuditLog.ts';
import { Role } from '../models/Role.ts';
import { Task } from '../models/Task.ts';
import { User } from '../models/User.ts';

function buildMonthlyBuckets(monthsBack = 6) {
  const buckets: Array<{ key: string; label: string; year: number; month: number }> = [];
  const now = new Date();
  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
    buckets.push({ key, label, year: d.getFullYear(), month: d.getMonth() + 1 });
  }
  return buckets;
}

export async function getOverviewAnalytics(_req: Request, res: Response): Promise<void> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [roles, totalUsers, activeUsers, suspendedUsers, pendingUsers, recentRegistrations, recentUsers, recentAuditLogs] =
    await Promise.all([
      Role.find().lean(),
      User.countDocuments(),
      User.countDocuments({ status: 'active' }),
      User.countDocuments({ status: 'suspended' }),
      User.countDocuments({ status: 'pending' }),
      User.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
      User.find()
        .populate('role', 'name slug')
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      AuditLog.find().sort({ createdAt: -1 }).limit(8).lean(),
    ]);

  const adminRole = roles.find((r) => r.slug === 'ADMIN');
  const managerRole = roles.find((r) => r.slug === 'MANAGER');

  const [totalAdmins, totalManagers, totalTasks, completedTasks] = await Promise.all([
    adminRole ? User.countDocuments({ role: adminRole._id }) : 0,
    managerRole ? User.countDocuments({ role: managerRole._id }) : 0,
    Task.countDocuments(),
    Task.countDocuments({ status: 'completed' }),
  ]);

  res.json({
    metrics: {
      totalUsers,
      activeUsers,
      suspendedUsers,
      pendingUsers,
      totalManagers,
      totalAdmins,
      recentRegistrations,
      totalTasks,
      completedTasks,
    },
    recentUsers,
    recentAuditLogs,
  });
}

export async function getUserAnalytics(_req: Request, res: Response): Promise<void> {
  const buckets = buildMonthlyBuckets(6);
  const startDate = new Date(buckets[0].year, buckets[0].month - 1, 1);

  const [monthlyAgg, statusAgg, baseCount] = await Promise.all([
    User.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
          registrations: { $sum: 1 },
        },
      },
    ]),
    User.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]),
    User.countDocuments({ createdAt: { $lt: startDate } }),
  ]);

  const monthlyMap = new Map(
    monthlyAgg.map((m) => [`${m._id.year}-${String(m._id.month).padStart(2, '0')}`, m.registrations as number])
  );

  let cumulative = baseCount;
  const monthlyTrends = buckets.map((b) => {
    const registrations = monthlyMap.get(b.key) || 0;
    cumulative += registrations;
    return {
      month: b.label,
      registrations,
      totalUsers: cumulative,
    };
  });

  const statusBreakdown = ['active', 'suspended', 'pending'].map((st) => {
    const found = statusAgg.find((s) => s._id === st);
    return {
      name: st.charAt(0).toUpperCase() + st.slice(1),
      value: found ? found.count : 0,
    };
  });

  res.json({
    monthlyTrends,
    statusBreakdown,
  });
}

export async function getRoleAnalytics(_req: Request, res: Response): Promise<void> {
  const [roles, roleCounts] = await Promise.all([
    Role.find().sort({ hierarchyLevel: -1 }).lean(),
    User.aggregate([
      { $group: { _id: '$role', count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(roleCounts.map((r) => [String(r._id), r.count as number]));
  const distribution = roles.map((r) => ({
    name: r.name,
    slug: r.slug,
    count: countMap.get(String(r._id)) || 0,
  }));

  res.json({ distribution });
}

export async function getManagerTeamAnalytics(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
    return;
  }

  const teamMembers = await User.find({
    managerId: new Types.ObjectId(req.authUser.id),
  })
    .select('_id name status')
    .lean();

  const memberIds = teamMembers.map((m) => m._id);
  const managerObjId = new Types.ObjectId(req.authUser.id);

  const tasks = await Task.find({
    $or: [
      { teamManagerId: managerObjId },
      { createdBy: managerObjId },
      { assignedTo: { $in: [...memberIds, managerObjId] } },
    ],
  })
    .populate('assignedTo', 'name')
    .lean();

  const statusCounts = { pending: 0, in_progress: 0, completed: 0, blocked: 0 };
  const memberPerfMap = new Map<string, { name: string; completed: number; active: number }>();

  for (const m of teamMembers) {
    memberPerfMap.set(m._id.toString(), { name: m.name, completed: 0, active: 0 });
  }

  for (const t of tasks) {
    if (t.status in statusCounts) {
      statusCounts[t.status as keyof typeof statusCounts] += 1;
    }
    const assignee = t.assignedTo as unknown as { _id: Types.ObjectId; name: string } | null;
    if (assignee) {
      const id = assignee._id.toString();
      const entry = memberPerfMap.get(id) || { name: assignee.name, completed: 0, active: 0 };
      if (t.status === 'completed') entry.completed += 1;
      else entry.active += 1;
      memberPerfMap.set(id, entry);
    }
  }

  res.json({
    summary: {
      teamSize: teamMembers.length,
      activeMembers: teamMembers.filter((m) => m.status === 'active').length,
      totalTasks: tasks.length,
      completedTasks: statusCounts.completed,
      pendingTasks: statusCounts.pending + statusCounts.in_progress + statusCounts.blocked,
    },
    taskStatusChart: [
      { name: 'Pending', count: statusCounts.pending },
      { name: 'In Progress', count: statusCounts.in_progress },
      { name: 'Completed', count: statusCounts.completed },
      { name: 'Blocked', count: statusCounts.blocked },
    ],
    memberPerformanceChart: Array.from(memberPerfMap.values()),
  });
}

export async function getUserPersonalAnalytics(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
    return;
  }

  const tasks = await Task.find({ assignedTo: new Types.ObjectId(req.authUser.id) }).lean();
  const completed = tasks.filter((t) => t.status === 'completed').length;
  const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
  const pending = tasks.filter((t) => t.status === 'pending').length;
  const blocked = tasks.filter((t) => t.status === 'blocked').length;

  res.json({
    summary: {
      totalTasks: tasks.length,
      completed,
      inProgress,
      pending,
      blocked,
      completionRate: tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0,
    },
  });
}
