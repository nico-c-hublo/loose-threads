// The color of a project, which the styles use.
import "react";

declare module "react" {
  interface CSSProperties {
    "--c"?: string | undefined;
  }
}
