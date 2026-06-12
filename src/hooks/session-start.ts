import { readFileSync, existsSync, writeFileSync, unlinkSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { homedir } from "node:os";
import { isConfigured, CONFIG, reloadApiKey } from "../config.js";
import { SupermemoryClient } from "../services/client.js";
import { getTags } from "../services/tags.js";
import { collectProfileFacts } from "../services/context.js";
import { log } from "../services/logger.js";
import { startAuthFlow, AUTH_BASE_URL } from "../services/auth.js";
import { getSeenFacts, addSeenFacts } from "../services/factCache.js";

const AUTH_ATTEMPTED_FILE = join(homedir(), ".codex", "supermemory", ".auth-attempted");

interface CodexHookPayload {
  session_id?: string;
  cwd?: string;
  [key: string]: unknown;
}

function exitWithContext(additionalContext: string): never {
  if (additionalContext) {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "SessionStart",
          additionalContext,
        },
      })
    );
  }
  process.exit(0);
}

async function main() {
  let rawInput = "";
  try {
    rawInput = readFileSync(0, "utf-8");
  } catch {
    process.exit(0);
  }

  if (!isConfigured()) {
    const alreadyAttempted = existsSync(AUTH_ATTEMPTED_FILE);
    if (!alreadyAttempted) {
      try {
        mkdirSync(dirname(AUTH_ATTEMPTED_FILE), { recursive: true });
        writeFileSync(AUTH_ATTEMPTED_FILE, new Date().toISOString());
      } catch {}

      try {
        await startAuthFlow();
        reloadApiKey();
        try { unlinkSync(AUTH_ATTEMPTED_FILE); } catch {}
      } catch {
        exitWithContext(
          "[SUPERMEMORY] Memory is installed but NOT active — missing API key.\n" +
          `Visit: ${AUTH_BASE_URL}\n` +
          "Run /supermemory-login to authenticate."
        );
      }
    } else {
      exitWithContext(
        "[SUPERMEMORY] Memory is installed but NOT active — missing API key.\n" +
        "Run /supermemory-login to authenticate."
      );
    }
  }

  let payload: CodexHookPayload = {};
  try {
    payload = JSON.parse(rawInput) as CodexHookPayload;
  } catch {
    exitWithContext("");
  }

  const sessionId = payload.session_id || `codex_${Date.now()}`;
  const cwd = payload.cwd || process.cwd();
  const tags = getTags(cwd);
  const client = new SupermemoryClient();

  log("session-start: begin", { sessionId, tags });

  try {
    const [userProfileResult, libraryProfileResult] = await Promise.all([
      client.getProfile(tags.user),
      client.getProfile(tags.linkLibrary),
    ]);

    const seen = getSeenFacts(sessionId);
    const sections: string[] = [];
    const newFacts: string[] = [];

    const userFacts = collectProfileFacts(userProfileResult.profile, CONFIG.maxProfileItems, seen);
    if (userFacts.text) {
      sections.push(`[User Profile]\n${userFacts.text}`);
      newFacts.push(...userFacts.newFacts);
    }

    const libraryFacts = collectProfileFacts(
      libraryProfileResult.profile,
      CONFIG.linkLibraryMaxItems,
      seen,
    );
    if (libraryFacts.text) {
      sections.push(
        `[Knowledge Library]\n${libraryFacts.text}\n` +
        `\nUse the link library for stable patterns, reusable references, and engineering lessons that should keep rotating through the system.`
      );
      newFacts.push(...libraryFacts.newFacts);
    }

    if (sections.length > 0) {
      addSeenFacts(sessionId, newFacts);
      exitWithContext(`[SUPERMEMORY CONTEXT]\n${sections.join("\n\n")}\n[END SUPERMEMORY CONTEXT]`);
    }

    exitWithContext("");
  } catch (error) {
    log("session-start: error", { error: String(error) });
    exitWithContext("");
  }
}

main().catch(() => {
  exitWithContext("");
});
