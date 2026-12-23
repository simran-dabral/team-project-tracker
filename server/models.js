import mongoose from 'mongoose';

const { Schema, model } = mongoose;

export const STATUSES = ['todo', 'doing', 'done'];

export const User = model('User', new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  role: { type: String, default: 'member' },
}));

const userRef = { type: Schema.Types.ObjectId, ref: 'User' };

export const Project = model('Project', new Schema({
  name: { type: String, required: true },
  owner: { ...userRef, required: true },
  members: [userRef],
}, { timestamps: true }));

export const Task = model('Task', new Schema({
  project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  status: { type: String, enum: STATUSES, default: 'todo' },
  assignee: { ...userRef, default: null },
}, { timestamps: true }));

export const users = {
  count: () => User.countDocuments(),
  findById: (id) => User.findById(id),
  findByEmail: (email) => User.findOne({ email }),
  create: (data) => User.create(data),
};
