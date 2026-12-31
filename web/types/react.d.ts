// What the styles are told of an element: the color of its project, and how deep it is in the tree.
import "react";

declare module "react" {
  interface CSSProperties {
    "--c"?: string | undefined;
    "--n"?: number | undefined;
    "--count"?: number | undefined;
    "--days"?: number | undefined;
    "--at"?: number | undefined;
  }
}
