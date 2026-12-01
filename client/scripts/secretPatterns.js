export const SECRET_PATTERNS = [
  ["a database connection string with a password", /mongodb(?:\+srv)?:\/\/[^\s"'`:@/]+:[^\s"'`@]+@/i],
  ["a private key", /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/],
  ["a Stripe-style secret key", /\bsk_(?:live|test)_[0-9a-zA-Z]{10,}/],
  ["an AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["a Cloudinary URL with its secret", /cloudinary:\/\/\d+:[\w-]+@/i],
  ["a GitHub token", /\bgh[pousr]_[0-9A-Za-z]{30,}/],
  ["a Slack token", /\bxox[abprs]-[0-9A-Za-z-]{10,}/],
];

export const SECRET_NAME = /(SECRET|PASSWORD|PASSWD|PRIVATE|TOKEN|CREDENTIAL|MONGO|DATABASE_URL|SMTP)/i;
