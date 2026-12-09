import { OAuth2Client } from "google-auth-library";
import * as fs from "node:fs";
import * as path from "node:path";
import * as http from "node:http";
import * as url from "node:url";

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const CREDENTIALS_PATH = path.join(__dirname, "..", "credentials.json");
const TOKEN_PATH = path.join(__dirname, "..", "token.json");
const SCOPES = [
  "https://www.googleapis.com/auth/presentations",
  "https://www.googleapis.com/auth/documents",
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive.file",
];

interface Credentials {
  installed: {
    client_id: string;
    client_secret: string;
    redirect_uris: string[];
  };
}

export function loadCredentials(): Credentials {
  const content = fs.readFileSync(CREDENTIALS_PATH, "utf-8");
  return JSON.parse(content) as Credentials;
}

export function getAuthClient(): OAuth2Client {
  const creds = loadCredentials();
  const { client_id, client_secret } = creds.installed;
  const oAuth2Client = new OAuth2Client(client_id, client_secret, "http://localhost:3939/callback");

  if (fs.existsSync(TOKEN_PATH)) {
    const token = JSON.parse(fs.readFileSync(TOKEN_PATH, "utf-8"));
    oAuth2Client.setCredentials(token);
  }

  return oAuth2Client;
}

async function authenticate(): Promise<void> {
  const creds = loadCredentials();
  const { client_id, client_secret } = creds.installed;
  const oAuth2Client = new OAuth2Client(client_id, client_secret, "http://localhost:3939/callback");

  const authUrl = oAuth2Client.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
  });

  console.log("Open this URL in your browser to authorize:\n");
  console.log(authUrl);
  console.log("\nWaiting for authorization...");

  const code = await new Promise<string>((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const parsedUrl = url.parse(req.url ?? "", true);
      if (parsedUrl.pathname === "/callback") {
        const authCode = parsedUrl.query["code"] as string | undefined;
        if (authCode) {
          res.writeHead(200, { "Content-Type": "text/html" });
          res.end("<h1>Authorization successful! You can close this tab.</h1>");
          server.close();
          resolve(authCode);
        } else {
          res.writeHead(400);
          res.end("No code found");
          server.close();
          reject(new Error("No authorization code received"));
        }
      }
    });
    server.listen(3939);
  });

  const { tokens } = await oAuth2Client.getToken(code);
  fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2));
  console.log("\nToken saved to token.json. Authentication complete!");
}

// Run authentication only when executed directly
const isMain = process.argv[1]?.endsWith("auth.js");
if (isMain) {
  authenticate().catch(console.error);
}
