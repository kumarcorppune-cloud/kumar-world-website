
require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const session = require("express-session");
const MongoStore = require("connect-mongo").default;
const bcrypt = require("bcryptjs");
const nodemailer = require("nodemailer");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 5000;

// =============================================
// ENVIRONMENT CHECK
// =============================================

const requiredVariables = [
    "MONGODB_URI",
    "ADMIN_USERNAME",
    "ADMIN_PASSWORD_HASH",
    "SESSION_SECRET"
];

const missingVariables = requiredVariables.filter(
    (key) => !process.env[key]
);

if (missingVariables.length > 0) {
    throw new Error(
        `Missing required environment variables: ${missingVariables.join(", ")}`
    );
}

// Vercel runs behind a proxy
app.set("trust proxy", 1);

// =============================================
// BASIC MIDDLEWARE
// =============================================

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// =============================================
// MONGODB ENQUIRY MODEL
// =============================================

const enquirySchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    phone: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        trim: true,
        lowercase: true
    },
    couponCode: {
        type: String
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

enquirySchema.index(
    { couponCode: 1 },
    { unique: true, sparse: true }
);

const Enquiry = mongoose.model(
    "Enquiry",
    enquirySchema,
    "enquiries"
);

// =============================================
// 30-DAY MOBILE COOLDOWN MODEL
// =============================================

const phoneCooldownSchema = new mongoose.Schema({
    phone: {
        type: String,
        required: true
    },
    token: {
        type: String,
        required: true
    },
    expiresAt: {
        type: Date,
        required: true
    }
});

phoneCooldownSchema.index(
    { phone: 1 },
    { unique: true }
);

phoneCooldownSchema.index(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
);

const PhoneCooldown = mongoose.model(
    "PhoneCooldown",
    phoneCooldownSchema,
    "phoneCooldowns"
);

// =============================================
// PERMANENT EMAIL RESTRICTION MODEL
// =============================================

const emailClaimSchema = new mongoose.Schema({
    email: {
        type: String,
        required: true,
        lowercase: true,
        trim: true
    },
    token: {
        type: String,
        required: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

emailClaimSchema.index(
    { email: 1 },
    { unique: true }
);

const EmailClaim = mongoose.model(
    "EmailClaim",
    emailClaimSchema,
    "emailClaims"
);

// =============================================
// MONGODB CONNECTION - VERCEL COMPATIBLE
// =============================================

let dbConnectionPromise = null;

async function connectDatabase() {
    if (mongoose.connection.readyState === 1) {
        return;
    }

    if (!dbConnectionPromise) {
        dbConnectionPromise = mongoose.connect(
            process.env.MONGODB_URI
        )
            .then(async () => {
                console.log("MongoDB Connected Successfully!");

                await Enquiry.init();
                await PhoneCooldown.init();
                await EmailClaim.init();

                console.log("30-Day Mobile Number Protection Ready!");
                console.log("Permanent Email Protection Ready!");
                console.log("Unique PWC Coupon Code System Ready!");
            })
            .catch((error) => {
                dbConnectionPromise = null;
                throw error;
            });
    }

    await dbConnectionPromise;
}

// =============================================
// SESSION CONFIGURATION
// =============================================

app.use(
    session({
        name: "kumarworld_admin_sid",
        secret: process.env.SESSION_SECRET,
        resave: false,
        saveUninitialized: false,

        store: MongoStore.create({
            mongoUrl: process.env.MONGODB_URI,
            collectionName: "adminSessions",
            ttl: 60 * 60 * 8
        }),

        cookie: {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "strict",
            maxAge: 1000 * 60 * 60 * 8
        }
    })
);

// =============================================
// ENSURE DATABASE CONNECTION BEFORE API ROUTES
// =============================================

app.use(async (req, res, next) => {
    try {
        await connectDatabase();
        next();
    } catch (error) {
        console.error(
            "MongoDB connection failed:",
            error.message
        );

        res.status(503).json({
            success: false,
            message: "Database connection unavailable."
        });
    }
});

// =============================================
// PWC COUPON CODE GENERATOR
// Format: PWCYYMMDD-NNNN
// Indian Standard Time
// =============================================

function generateCouponCode() {
    const parts = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        year: "2-digit",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const values = {};

    for (const part of parts) {
        values[part.type] = part.value;
    }

    const dateCode =
        values.year + values.month + values.day;

    const randomNumber = String(
        crypto.randomInt(0, 10000)
    ).padStart(4, "0");

    return `PWC${dateCode}-${randomNumber}`;
}

// =============================================
// GMAIL CONFIGURATION
// =============================================

const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_APP_PASSWORD
    }
});

// =============================================
// ADMIN AUTHENTICATION
// =============================================

function requireAdmin(req, res, next) {
    if (req.session && req.session.isAdmin === true) {
        return next();
    }

    return res.status(401).json({
        success: false,
        authenticated: false,
        message: "Unauthorized. Please login."
    });
}

// =============================================
// API STATUS
// =============================================

app.get("/api/status", (req, res) => {
    res.json({
        success: true,
        message: "Kumar World API is running"
    });
});

// =============================================
// CUSTOMER ENQUIRY
// =============================================

app.post("/api/enquiries", async (req, res) => {
    let phone = "";
    let cooldownToken = "";
    let emailClaimToken = "";
    let enquirySaved = false;
    let email = "";

    const releaseClaims = async () => {
        if (enquirySaved) return;

        if (emailClaimToken) {
            await EmailClaim.deleteOne({
                email,
                token: emailClaimToken
            });
        }

        if (cooldownToken && phone) {
            await PhoneCooldown.deleteOne({
                phone,
                token: cooldownToken
            });
        }
    };

    try {
        const name = String(req.body.name || "").trim();

        const rawPhone = String(
            req.body.phone ?? req.body.mobile ?? ""
        ).trim();

        email = String(req.body.email || "")
            .trim()
            .toLowerCase();

        if (!name || !rawPhone || !email) {
            return res.status(400).json({
                success: false,
                message: "Please fill all required fields."
            });
        }

        // EMAIL VALIDATION

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address."
            });
        }

        // MOBILE VALIDATION

        if (!/^[+\d\s()-]+$/.test(rawPhone)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid Indian mobile number."
            });
        }

        phone = rawPhone.replace(/\D/g, "");

        if (phone.length === 12 && phone.startsWith("91")) {
            phone = phone.substring(2);
        }

        if (!/^[6-9]\d{9}$/.test(phone)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid 10-digit Indian mobile number."
            });
        }

        if (/^(\d)\1{9}$/.test(phone)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a genuine mobile number."
            });
        }

        const now = new Date();

        // CHECK PERMANENT EMAIL RESTRICTION

        const existingEmail = await Enquiry.findOne({
            email
        }).lean();

        if (existingEmail) {
            return res.status(409).json({
                success: false,
                duplicate: true,
                message: "This email address has already been used for an enquiry. Please use another email address."
            });
        }

        // CHECK 30-DAY MOBILE RESTRICTION

        const thirtyDaysAgo = new Date(
            now.getTime() - 30 * 24 * 60 * 60 * 1000
        );

        const existingEnquiry = await Enquiry.findOne({
            phone,
            createdAt: {
                $gte: thirtyDaysAgo
            }
        }).lean();

        if (existingEnquiry) {
            return res.status(409).json({
                success: false,
                duplicate: true,
                message: "This mobile number has already been submitted. Please try again after 30 days."
            });
        }

        // CLAIM EMAIL PERMANENTLY

        emailClaimToken = crypto.randomUUID();

        try {
            await EmailClaim.create({
                email,
                token: emailClaimToken
            });
        } catch (emailError) {
            if (emailError.code === 11000) {
                emailClaimToken = "";

                return res.status(409).json({
                    success: false,
                    duplicate: true,
                    message: "This email address has already been used for an enquiry. Please use another email address."
                });
            }

            throw emailError;
        }

        // CLAIM 30-DAY MOBILE COOLDOWN

        cooldownToken = crypto.randomUUID();

        const expiresAt = new Date(
            now.getTime() + 30 * 24 * 60 * 60 * 1000
        );

        try {
            await PhoneCooldown.findOneAndUpdate(
                {
                    phone,
                    expiresAt: { $lte: now }
                },
                {
                    $set: {
                        token: cooldownToken,
                        expiresAt
                    },
                    $setOnInsert: {
                        phone
                    }
                },
                {
                    upsert: true,
                    new: true,
                    runValidators: true
                }
            );
        } catch (claimError) {
            if (claimError.code === 11000) {
                await releaseClaims();
                emailClaimToken = "";

                return res.status(409).json({
                    success: false,
                    duplicate: true,
                    message: "This mobile number has already been submitted. Please try again after 30 days."
                });
            }

            throw claimError;
        }

        // GENERATE UNIQUE COUPON AND SAVE ENQUIRY

        let enquiry = null;

        try {
            for (let attempt = 0; attempt < 30; attempt++) {
                const couponCode = generateCouponCode();

                try {
                    enquiry = await Enquiry.create({
                        name,
                        phone,
                        email,
                        couponCode
                    });

                    enquirySaved = true;
                    break;
                } catch (saveError) {
                    if (
                        saveError.code === 11000 &&
                        (
                            saveError.keyPattern?.couponCode ||
                            saveError.keyValue?.couponCode
                        )
                    ) {
                        continue;
                    }

                    throw saveError;
                }
            }

            if (!enquiry) {
                throw new Error(
                    "Could not generate a unique coupon code. Please try again."
                );
            }
        } catch (saveError) {
            await releaseClaims();

            emailClaimToken = "";
            cooldownToken = "";

            throw saveError;
        }

        // SEND ADMIN AND CUSTOMER EMAILS

        try {
            if (
                !process.env.EMAIL_USER ||
                !process.env.EMAIL_APP_PASSWORD
            ) {
                throw new Error(
                    "Gmail credentials are missing."
                );
            }

            const adminEmail = {
                from: `"Kumar World Website" <${process.env.EMAIL_USER}>`,
                to: process.env.EMAIL_USER,
                subject: `New Enquiry - ${enquiry.couponCode}`,

                text: `
New customer enquiry received!

Enquiry Coupon Code: ${enquiry.couponCode}

Customer Name: ${name}
Mobile Number: ${phone}
Email Address: ${email}

Project: Kumar Park Imperial
Location: Hadapsar, Pune

Please contact the customer.

Regards,
Kumar World Website
                `
            };

            const customerEmail = {
                from: `"Kumar World" <${process.env.EMAIL_USER}>`,
                to: email,
                subject: "Thank You for Your Enquiry - Kumar World",

                text: `
Dear ${name},

Thank you for your interest in Kumar Park Imperial by Kumar World.

We have successfully received your enquiry.

Our team will contact you soon.

Project: Kumar Park Imperial
Location: Hadapsar, Pune

Regards,
Kumar World Team
                `
            };

            const results = await Promise.allSettled([
                transporter.sendMail(adminEmail),
                transporter.sendMail(customerEmail)
            ]);

            if (results[0].status === "fulfilled") {
                console.log(
                    `Admin notification sent. Coupon: ${enquiry.couponCode}`
                );
            } else {
                console.error(
                    "Admin email failed:",
                    results[0].reason.message
                );
            }

            if (results[1].status === "fulfilled") {
                console.log("Customer confirmation email sent.");
            } else {
                console.error(
                    "Customer email failed:",
                    results[1].reason.message
                );
            }
        } catch (emailError) {
            console.error(
                "Email sending failed:",
                emailError.message
            );
        }

        return res.status(201).json({
            success: true,
            message: "Thank you! Your enquiry has been saved successfully. Our team will contact you soon.",
            enquiryId: enquiry._id
        });

    } catch (error) {
        if (!enquirySaved) {
            try {
                await releaseClaims();
            } catch (cleanupError) {
                console.error(
                    "Claim cleanup error:",
                    cleanupError.message
                );
            }
        }

        console.error("Enquiry error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to save enquiry. Please try again."
        });
    }
});

// =============================================
// ADMIN LOGIN
// =============================================

app.post("/api/admin/login", async (req, res) => {
    try {
        const username = String(req.body.username || "");
        const password = String(req.body.password || "");

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: "Enter username and password."
            });
        }

        const usernameMatches =
            username === process.env.ADMIN_USERNAME;

        const passwordMatches = await bcrypt.compare(
            password,
            process.env.ADMIN_PASSWORD_HASH
        );

        if (!usernameMatches || !passwordMatches) {
            return res.status(401).json({
                success: false,
                message: "Incorrect username or password."
            });
        }

        req.session.regenerate((error) => {
            if (error) {
                console.error("Session error:", error.message);

                return res.status(500).json({
                    success: false,
                    message: "Login failed. Please try again."
                });
            }

            req.session.isAdmin = true;

            req.session.save((saveError) => {
                if (saveError) {
                    console.error(
                        "Session save error:",
                        saveError.message
                    );

                    return res.status(500).json({
                        success: false,
                        message: "Could not create admin session."
                    });
                }

                return res.json({
                    success: true,
                    message: "Admin login successful."
                });
            });
        });

    } catch (error) {
        console.error("Admin login error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Server error during login."
        });
    }
});

// =============================================
// CHECK ADMIN SESSION
// =============================================

app.get("/api/admin/me", (req, res) => {
    if (req.session && req.session.isAdmin === true) {
        return res.json({
            success: true,
            authenticated: true
        });
    }

    return res.status(401).json({
        success: false,
        authenticated: false,
        message: "Not logged in."
    });
});

// =============================================
// GET ALL ENQUIRIES
// =============================================

app.get(
    "/api/admin/enquiries",
    requireAdmin,
    async (req, res) => {
        try {
            const enquiries = await Enquiry.find()
                .sort({ createdAt: -1 })
                .lean();

            return res.json({
                success: true,
                enquiries
            });

        } catch (error) {
            console.error(
                "Fetch enquiries error:",
                error.message
            );

            return res.status(500).json({
                success: false,
                message: "Unable to fetch enquiries."
            });
        }
    }
);

// =============================================
// DELETE ENQUIRY
// EMAIL CLAIM IS NOT DELETED
// =============================================

app.delete(
    "/api/admin/enquiries/:id",
    requireAdmin,
    async (req, res) => {
        try {
            const id = req.params.id;

            if (!mongoose.Types.ObjectId.isValid(id)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid enquiry ID."
                });
            }

            const deleted = await Enquiry.findByIdAndDelete(id);

            if (!deleted) {
                return res.status(404).json({
                    success: false,
                    message: "Enquiry not found."
                });
            }

            return res.json({
                success: true,
                message: "Enquiry deleted successfully."
            });

        } catch (error) {
            console.error(
                "Delete enquiry error:",
                error.message
            );

            return res.status(500).json({
                success: false,
                message: "Unable to delete enquiry."
            });
        }
    }
);

// =============================================
// ADMIN LOGOUT
// =============================================

app.post("/api/admin/logout", (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            return res.status(500).json({
                success: false,
                message: "Logout failed."
            });
        }

        res.clearCookie("kumarworld_admin_sid", {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "strict"
        });

        return res.json({
            success: true,
            message: "Logged out successfully."
        });
    });
});

// =============================================
// UNKNOWN API ROUTES
// =============================================

app.use("/api", (req, res) => {
    res.status(404).json({
        success: false,
        message: "API route not found."
    });
});

// =============================================
// SERVE WEBSITE FILES LOCALLY
// Frontend files are inside public folder
// =============================================

app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
    res.sendFile(
        path.join(__dirname, "public", "index.html")
    );
});

// =============================================
// LOCAL COMPUTER: START SERVER
// =============================================

if (require.main === module) {
    connectDatabase()
        .then(() => {
            app.listen(PORT, () => {
                console.log(
                    `Kumar World server running at http://localhost:${PORT}`
                );
            });
        })
        .catch((error) => {
            console.error(
                "MongoDB connection failed:",
                error.message
            );

            process.exit(1);
        });
}

// =============================================
// VERCEL: EXPORT EXPRESS APP
// =============================================

module.exports = app;
