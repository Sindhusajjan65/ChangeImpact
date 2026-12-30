const bcrypt = require('bcryptjs');
const User = require('../models/User');
const generateToken = require('../utils/generateToken');

/**
 * Formats a Mongoose User document into a safe public response object.
 * Guarantees the password hash is never returned.
 */
function formatUserResponse(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

/**
 * @route   POST /api/auth/register
 * @desc    Register a new user account, hash password, return JWT + user profile
 * @access  Public
 */
async function registerUser(req, res, next) {
  try {
    const { name, email, password } = req.body;

    // 1. Check whether an account already uses this email
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.',
      });
    }

    // 2. Hash the password with a random salt (cost factor 10)
    //    Plain-text passwords are NEVER stored in MongoDB.
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // 3. Create and persist the user
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
    });

    // 4. Sign a JWT so the user is logged in immediately after registration
    const token = generateToken(user._id);

    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        token,
        user: formatUserResponse(user),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * @route   POST /api/auth/login
 * @desc    Authenticate user credentials and return a JWT token
 * @access  Public
 */
async function loginUser(req, res, next) {
  try {
    const { email, password } = req.body;

    // 1. Explicitly select `+password` because the User schema hides it by default
    const user = await User.findOne({ email }).select('+password');

    // Return the same generic message whether the email is unknown or password is wrong
    // so attackers cannot probe which emails are registered.
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    // 2. Compare the submitted plain password against the stored bcrypt hash
    const isPasswordMatch = await bcrypt.compare(password, user.password);
    if (!isPasswordMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    // 3. Issue a fresh JWT
    const token = generateToken(user._id);

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: formatUserResponse(user),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * @route   GET /api/auth/me
 * @desc    Return the currently authenticated user's profile
 * @access  Private (requires valid Bearer JWT)
 */
async function getMe(req, res) {
  return res.status(200).json({
    success: true,
    message: 'User profile retrieved successfully',
    data: {
      user: formatUserResponse(req.user),
    },
  });
}

module.exports = {
  registerUser,
  loginUser,
  getMe,
};
