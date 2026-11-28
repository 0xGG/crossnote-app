import * as git from "isomorphic-git";
import { fs } from "./fs";

// A submodule is tracked in its parent repository only as a pointer: an entry
// of mode 160000 holding a commit ID. Files in that directory on disk belong
// to the submodule, so the parent neither stages nor replaces them. With
// `along`, only the folders containing that path are visited.
export async function gitlinks(
  dir: string,
  tree: git.Walker,
  along?: string,
): Promise<Map<string, string>> {
  const links = new Map<string, string>();
  await git.walk({
    fs,
    dir,
    trees: [tree],
    map: async (file, [entry]) => {
      if (file === ".") return true;
      if (along !== undefined && !along.startsWith(file + "/")) return null;
      if ((await entry?.type()) === "commit")
        links.set(file, await entry!.oid());
      return true;
    },
  });
  return links;
}

// Puts submodule pointers into the index in place of any files staged from
// their folders.
export async function stageGitlinks(dir: string, links: Map<string, string>) {
  for (const [filepath, oid] of links) {
    await git.remove({ fs, dir, filepath });
    await git.updateIndex({
      fs,
      dir,
      filepath,
      oid,
      mode: 0o160000,
      add: true,
    });
  }
}

export async function stageLocalFile(dir: string, filepath: string) {
  const args = { fs, dir, filepath };
  // A notebook's ignore rules also govern local edits to tracked files.
  if (await git.isIgnored(args)) return;
  if ((await gitlinks(dir, git.STAGE(), filepath)).size) return;
  await git.add(args);
}
