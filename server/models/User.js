const mongoose = require('mongoose');

/**
 * User schema stores account information in MongoDB.
 *
 * Security design:
 * - email is unique and normalized to lowercase so "User@Mail.com" and "user@mail.com"
 *   are treated as the same account.
 * - password has `select: false`, which tells Mongoose NOT to include the password
 *   hash in query results unless we explicitly ask for `.select('+password')`.
 * - timestamps: true automatically creates and maintains `createdAt` and `updatedAt`.
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name must not exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

/**
 * Safety net: strip sensitive or internal fields whenever a User document
 * is converted to JSON (e.g., passed to res.json()).
 */
userSchema.set('toJSON', {
  transform: (doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    delete ret.password;
    return ret;
  },
});

const User = mongoose.model('User', userSchema);

module.exports = User;
