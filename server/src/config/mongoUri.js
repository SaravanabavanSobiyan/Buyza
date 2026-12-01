const decode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

export const parseMongoUri = (uri) => {
  const match = /^(mongodb(?:\+srv)?):\/\/(?:([^:@/]*)(?::([^@/]*))?@)?([^/?]+)\/?([^?]*)/i.exec(String(uri ?? "").trim());
  if (!match) return null;
  const hosts = match[4];
  return {
    scheme: match[1].toLowerCase(),
    user: match[2] ? decode(match[2]) : undefined,
    password: match[3] === undefined ? undefined : decode(match[3]),
    hosts,
    host: hosts.split(",")[0].replace(/:\d+$/, ""),
    database: decode(match[5] || ""),
    databaseRaw: match[5] || "",
  };
};

export const redactMongoUri = (uri) => {
  const parsed = parseMongoUri(uri);
  if (!parsed) return "[not a valid connection string]";
  const auth = parsed.user ? `${parsed.user}${parsed.password !== undefined ? ":***" : ""}@` : "";
  return `${parsed.scheme}://${auth}${parsed.hosts}/${parsed.databaseRaw}`;
};
