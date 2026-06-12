import { isConfigured, validateContainerTag, CONFIG } from "../config.js";
import { SupermemoryClient } from "../services/client.js";
import { getLinkLibraryTag } from "../services/tags.js";
import { formatProfile } from "../services/context.js";

function parseArgs(args: string[]): { mode: "search" | "save" | "forget"; content: string } {
  const [first, ...rest] = args;
  if (first === "save" || first === "forget" || first === "search") {
    return { mode: first, content: rest.join(" ") };
  }
  return { mode: "search", content: args.join(" ") };
}

function formatSearchOutput(profileText: string | null, memories: string[]): string {
  const parts: string[] = [];

  if (profileText) {
    parts.push(`[Knowledge Library Profile]\n${profileText}`);
  }

  if (memories.length > 0) {
    parts.push(
      `[Knowledge Library Matches]\n${memories.map((m, i) => `${i + 1}. ${m}`).join("\n")}`
    );
  }

  return parts.join("\n\n");
}

async function main(): Promise<void> {
  if (!isConfigured()) {
    console.error(
      "Supermemory is not authenticated.\n" +
      "Run /supermemory-login to connect, or set SUPERMEMORY_CODEX_API_KEY in your shell profile."
    );
    process.exit(1);
  }

  const { mode, content } = parseArgs(process.argv.slice(2));
  const linkLibraryTag = getLinkLibraryTag();

  const validationError = validateContainerTag(linkLibraryTag);
  if (validationError) {
    console.log(validationError);
    process.exit(1);
  }

  const client = new SupermemoryClient();

  if (mode === "save") {
    if (!content.trim()) {
      console.log('No content provided. Usage: node link-library.js save "content to save"');
      process.exit(0);
    }

    const result = await client.addMemory(content, linkLibraryTag, {
      type: "learned-pattern",
      source: "link-library",
      timestamp: new Date().toISOString(),
    });

    if (result.success) {
      await client.updateContainerTagName(linkLibraryTag, "Codex · Link Library");
      console.log(`Knowledge saved (id: ${result.id}) to link library`);
      return;
    }

    console.log(`Failed to save knowledge: ${result.error}`);
    return;
  }

  if (mode === "forget") {
    if (!content.trim()) {
      console.log('No content provided. Usage: node link-library.js forget "content to forget"');
      process.exit(0);
    }

    const result = await client.forgetMemory(content, linkLibraryTag);
    if (result.success) {
      console.log(`Knowledge forgotten from link library${result.id ? ` (id: ${result.id})` : ""}`);
      return;
    }

    console.log(`Failed to forget knowledge: ${result.error}`);
    return;
  }

  if (!content.trim()) {
    console.log('No search query provided. Usage: node link-library.js search "query"');
    process.exit(0);
  }

  const [profileResult, searchResult] = await Promise.all([
    client.getProfile(linkLibraryTag, content),
    client.searchMemories(content, linkLibraryTag),
  ]);

  const profileText = profileResult.success
    ? formatProfile(profileResult.profile, CONFIG.linkLibraryMaxItems)
    : null;
  const memories = searchResult.success
    ? (searchResult.results ?? [])
        .map((r) => r.memory || r.content || r.chunk || "")
        .filter((m) => m.trim().length > 0)
        .slice(0, CONFIG.maxMemories)
    : [];

  const output = formatSearchOutput(profileText, memories);
  if (output.trim()) {
    console.log(output);
  } else {
    console.log("No link library knowledge found yet.");
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.log(`Failed to manage link library: ${message}`);
});
