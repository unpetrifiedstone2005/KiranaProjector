import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';

/** GET /api/users (owner only) */
export async function listUsers(_req, res) {
  const users = await User.find().sort({ role: 1, name: 1 });
  res.json({ success: true, data: users });
}

/** POST /api/users { name, email, password, role } (owner only) */
export async function createUser(req, res) {
  const { password, ...fields } = req.validated.body;
  const user = await User.create({ ...fields, passwordHash: await User.hashPassword(password) });
  res.status(201).json({ success: true, data: user });
}

/** DELETE /api/users/:id (owner only). Refuses to delete yourself or the last owner. */
export async function deleteUser(req, res) {
  const { id } = req.validated.params;
  if (String(req.user._id) === id) {
    throw ApiError.conflict('CANNOT_DELETE_SELF', 'You cannot delete your own account');
  }
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound(`User ${id} not found`);
  if (user.role === 'owner' && (await User.countDocuments({ role: 'owner' })) <= 1) {
    throw ApiError.conflict('LAST_OWNER', 'The shop must keep at least one owner');
  }
  await user.deleteOne();
  res.json({ success: true, data: { _id: user._id } });
}
