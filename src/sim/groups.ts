/** Collects names into groups. Joining two names merges their whole groups. */
export class Groups {
  private parent = new Map<string, string>();

  /** The name that stands for the whole group. */
  find(name: string): string {
    const parent = this.parent.get(name) ?? name;
    if (parent === name) return name;
    const root = this.find(parent);
    this.parent.set(name, root);
    return root;
  }
  join(a: string, b: string) {
    this.parent.set(this.find(a), this.find(b));
  }
}
