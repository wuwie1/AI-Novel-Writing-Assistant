import { APP_VERSION } from "@/lib/constants";
import releaseNotes from "../../../../docs/releases/release-notes.md?raw";
import { i18n } from "@/i18n";

export interface DesktopReleaseNotes {
  version: string;
  title: string;
  summary: string;
  items: string[];
}

/**
 * In-app desktop update popup. Bound to the current package version via APP_VERSION
 * (from desktop/package.json at build time) and the matching
 * date block in docs/releases/release-notes.md. Dates remain the primary update
 * identifier; upstream desktop versions may appear in the block's description.
 */
function currentRelease(markdown: string): DesktopReleaseNotes {
  const version = APP_VERSION;
  const blocks = markdown.split(/^###\s+\d{4}-\d{2}-\d{2}[^\n]*\n/gm).slice(1);
  const versionPattern = new RegExp(`(^|[^\\d])v?${version.replaceAll(".", "\\.")}([^\\d]|$)`);
  const block = blocks.find(item => versionPattern.test(item)) ?? blocks[0];
  if (!block) return describeRelease(version);
  const content = block.split(/\r?\n/).map(line => line.trim());
  const summary = content.find(line => line && !line.startsWith("#") && !line.startsWith("-"));
  const items = content.filter(line => line.startsWith("- ")).map(line => line.slice(2));
  return describeRelease(version,summary,items);
}

function describeRelease(version:string, summary?:string, items:string[]=[]):DesktopReleaseNotes {
  return {version,items,
    get title(){return i18n.t("presentation.release.title",{ns:"layout"});},
    // Published release prose remains the original document; only UI fallback
    // and heading follow the interface language.
    get summary(){return summary??i18n.t("presentation.release.fallback",{ns:"layout"});},
  };
}

export const CURRENT_DESKTOP_RELEASE_NOTES: DesktopReleaseNotes = currentRelease(releaseNotes);
