import { expect, it } from "vitest";
import { clash, nearest, resolved } from "./colors";
it("snaps RGB values to the closest swatch",()=>expect(nearest("#306BFF").name).toBe("Electric Blue"));
it("uses the prototype's overlapping clash groups",()=>{expect(clash("#FF6A1F","#FFB020")).toBe(true);expect(clash("#D92B2B","#FFB020")).toBe(false);});
it("changes only the right kit and falls back when its away colour clashes",()=>{expect(resolved("#2F6BFF","#4FB3FF").b.name).toBe("Chalk White");expect(resolved("#2F6BFF","#4FB3FF","#2F6BFF").b.name).toBe("Blaze Red");expect(resolved("#FFB020","#4FB3FF").away).toBe(false);});
