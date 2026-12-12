import 'dotenv/config';
import User from '../models/User.js';
import { connectDB, disconnectDB } from '../config/db.js';

async function resetPassword() {
  const [emailArg, newPassword] = process.argv.slice(2);
  const email = emailArg?.trim().toLowerCase();

  if (!email || !newPassword || newPassword.length < 8 || newPassword.length > 72) {
    console.error('Usage: npm run reset-password -- <email> <newPassword> (password must be 8–72 characters)');
    process.exitCode = 1;
    return;
  }

  let connected = false;
  try {
    await connectDB();
    connected = true;

    const user = await User.findOne({ email });
    if (!user) {
      console.error(`No user found for ${email}`);
      process.exitCode = 1;
      return;
    }

    user.passwordHash = await User.hashPassword(newPassword);
    user.tokenVersion += 1;
    await user.save();
    console.log(`Password reset for ${user.email}. Existing sessions have been signed out.`);
  } finally {
    if (connected) await disconnectDB();
  }
}

resetPassword().catch((error) => {
  console.error('Password reset failed:', error.message);
  process.exitCode = 1;
});
