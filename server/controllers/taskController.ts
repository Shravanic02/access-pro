import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { Task } from '../models/Task.ts';
import { User } from '../models/User.ts';
import { createNotification, recordAuditLog } from '../services/auditService.ts';

export async function listTasks(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
    return;
  }

  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const priorityFilter = typeof req.query.priority === 'string' ? req.query.priority.trim() : '';

  const filter: Record<string, unknown> = {};

  if (req.authUser.roleSlug === 'ADMIN') {
    // Admin sees all tasks
  } else if (req.authUser.roleSlug === 'MANAGER') {
    const teamMembers = await User.find({ managerId: req.authUser.id }).select('_id').lean();
    const teamIds = teamMembers.map((m) => m._id);
    const managerObjId = new Types.ObjectId(req.authUser.id);
    filter.$or = [
      { teamManagerId: managerObjId },
      { createdBy: managerObjId },
      { assignedTo: { $in: [...teamIds, managerObjId] } },
    ];
  } else {
    filter.assignedTo = new Types.ObjectId(req.authUser.id);
  }

  if (statusFilter && ['pending', 'in_progress', 'completed', 'blocked'].includes(statusFilter)) {
    filter.status = statusFilter;
  }
  if (priorityFilter && ['low', 'medium', 'high', 'critical'].includes(priorityFilter)) {
    filter.priority = priorityFilter;
  }

  const tasks = await Task.find(filter)
    .populate('assignedTo', 'name email department jobTitle')
    .populate('createdBy', 'name email')
    .populate('teamManagerId', 'name email')
    .sort({ createdAt: -1 })
    .lean();

  res.json({ tasks });
}

export async function createTask(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
    return;
  }

  const assignee = await User.findById(String(req.body.assignedTo));
  if (!assignee) {
    res.status(404).json({ error: 'ASSIGNEE_NOT_FOUND', message: 'Assigned user not found.' });
    return;
  }

  // Manager scoping: Managers may only assign tasks to members of their own assigned team (or themselves)
  if (req.authUser.roleSlug === 'MANAGER') {
    const isSelf = assignee._id.toString() === req.authUser.id;
    const isTeamMember = assignee.managerId?.toString() === req.authUser.id;
    if (!isSelf && !isTeamMember) {
      res.status(403).json({
        error: 'TEAM_SCOPE_VIOLATION',
        message: 'Managers can only assign tasks to members of their own team.',
      });
      return;
    }
  }

  const teamManagerId =
    req.authUser.roleSlug === 'MANAGER'
      ? new Types.ObjectId(req.authUser.id)
      : assignee.managerId || null;

  const task = await Task.create({
    title: String(req.body.title).trim(),
    description: String(req.body.description || '').trim(),
    priority: req.body.priority || 'medium',
    status: 'pending',
    assignedTo: assignee._id,
    createdBy: new Types.ObjectId(req.authUser.id),
    teamManagerId,
    dueDate: req.body.dueDate ? new Date(String(req.body.dueDate)) : null,
    progressPercent: 0,
  });

  const populated = await Task.findById(task._id)
    .populate('assignedTo', 'name email department jobTitle')
    .populate('createdBy', 'name email')
    .lean();

  await recordAuditLog({
    req,
    action: 'TASK_CREATED',
    targetType: 'task',
    targetId: task._id.toString(),
    targetLabel: task.title,
    status: 'success',
    metadata: { assignedTo: assignee.email, priority: task.priority },
  });

  await createNotification({
    userId: assignee._id,
    title: 'New Task Assigned',
    message: `You were assigned "${task.title}" (${task.priority} priority).`,
    category: 'task',
    link: '/tasks',
  });

  res.status(201).json({ task: populated });
}

export async function updateTask(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
    return;
  }

  const task = await Task.findById(req.params.id);
  if (!task) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Task not found.' });
    return;
  }

  if (req.authUser.roleSlug === 'MANAGER') {
    const assignee = await User.findById(task.assignedTo);
    const ownsTask =
      task.teamManagerId?.toString() === req.authUser.id ||
      task.createdBy.toString() === req.authUser.id ||
      assignee?.managerId?.toString() === req.authUser.id;
    if (!ownsTask) {
      res.status(403).json({
        error: 'TEAM_SCOPE_VIOLATION',
        message: 'You can only edit tasks belonging to your team.',
      });
      return;
    }
  } else if (req.authUser.roleSlug !== 'ADMIN') {
    res.status(403).json({ error: 'FORBIDDEN', message: 'Insufficient permissions to edit task details.' });
    return;
  }

  if (typeof req.body.title === 'string') task.title = req.body.title.trim();
  if (typeof req.body.description === 'string') task.description = req.body.description.trim();
  if (req.body.priority) task.priority = req.body.priority;
  if (req.body.dueDate !== undefined) {
    task.dueDate = req.body.dueDate ? new Date(String(req.body.dueDate)) : null;
  }
  if (req.body.assignedTo) {
    const nextAssignee = await User.findById(String(req.body.assignedTo));
    if (!nextAssignee) {
      res.status(404).json({ error: 'ASSIGNEE_NOT_FOUND', message: 'New assignee not found.' });
      return;
    }
    if (
      req.authUser.roleSlug === 'MANAGER' &&
      nextAssignee._id.toString() !== req.authUser.id &&
      nextAssignee.managerId?.toString() !== req.authUser.id
    ) {
      res.status(403).json({
        error: 'TEAM_SCOPE_VIOLATION',
        message: 'Cannot reassign task outside your team.',
      });
      return;
    }
    task.assignedTo = nextAssignee._id;
  }

  if (req.body.status) {
    task.status = req.body.status;
    if (req.body.status === 'completed') {
      task.progressPercent = 100;
      task.completedAt = task.completedAt || new Date();
    } else {
      task.completedAt = null;
    }
  }
  if (typeof req.body.progressPercent === 'number') {
    task.progressPercent = req.body.progressPercent;
  }
  if (typeof req.body.progressNotes === 'string') {
    task.progressNotes = req.body.progressNotes.trim();
  }

  await task.save();

  const populated = await Task.findById(task._id)
    .populate('assignedTo', 'name email department jobTitle')
    .populate('createdBy', 'name email')
    .lean();

  await recordAuditLog({
    req,
    action: 'TASK_UPDATED',
    targetType: 'task',
    targetId: task._id.toString(),
    targetLabel: task.title,
    status: 'success',
  });

  res.json({ task: populated });
}

export async function updateTaskStatus(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
    return;
  }

  const task = await Task.findById(req.params.id);
  if (!task) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Task not found.' });
    return;
  }

  const isAssignee = task.assignedTo.toString() === req.authUser.id;
  const isAdmin = req.authUser.roleSlug === 'ADMIN';
  let isTeamManager = false;
  if (req.authUser.roleSlug === 'MANAGER') {
    const assignee = await User.findById(task.assignedTo);
    isTeamManager =
      task.teamManagerId?.toString() === req.authUser.id ||
      task.createdBy.toString() === req.authUser.id ||
      assignee?.managerId?.toString() === req.authUser.id;
  }

  if (!isAdmin && !isTeamManager && !isAssignee) {
    res.status(403).json({
      error: 'FORBIDDEN',
      message: 'You can only update status on tasks assigned to you or your team.',
    });
    return;
  }

  const nextStatus = req.body.status;
  task.status = nextStatus;

  if (nextStatus === 'completed') {
    task.progressPercent = 100;
    task.completedAt = new Date();
  } else {
    task.completedAt = null;
    if (typeof req.body.progressPercent === 'number') {
      task.progressPercent = req.body.progressPercent;
    } else if (nextStatus === 'in_progress' && task.progressPercent === 0) {
      task.progressPercent = 50;
    } else if (nextStatus === 'pending') {
      task.progressPercent = 0;
    }
  }

  if (typeof req.body.progressNotes === 'string') {
    task.progressNotes = req.body.progressNotes.trim();
  }

  await task.save();

  const populated = await Task.findById(task._id)
    .populate('assignedTo', 'name email department jobTitle')
    .populate('createdBy', 'name email')
    .lean();

  await recordAuditLog({
    req,
    action: 'TASK_STATUS_UPDATED',
    targetType: 'task',
    targetId: task._id.toString(),
    targetLabel: task.title,
    status: 'success',
    metadata: { status: task.status, progressPercent: task.progressPercent },
  });

  res.json({ task: populated });
}

export async function deleteTask(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
    return;
  }

  const task = await Task.findById(req.params.id);
  if (!task) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Task not found.' });
    return;
  }

  if (req.authUser.roleSlug === 'MANAGER') {
    const canDelete =
      task.teamManagerId?.toString() === req.authUser.id ||
      task.createdBy.toString() === req.authUser.id;
    if (!canDelete) {
      res.status(403).json({ error: 'TEAM_SCOPE_VIOLATION', message: 'Cannot delete tasks outside your team.' });
      return;
    }
  } else if (req.authUser.roleSlug !== 'ADMIN') {
    res.status(403).json({ error: 'FORBIDDEN', message: 'Insufficient permissions to delete tasks.' });
    return;
  }

  await Task.findByIdAndDelete(task._id);

  await recordAuditLog({
    req,
    action: 'TASK_DELETED',
    targetType: 'task',
    targetId: task._id.toString(),
    targetLabel: task.title,
    status: 'success',
  });

  res.json({ message: 'Task deleted.' });
}
