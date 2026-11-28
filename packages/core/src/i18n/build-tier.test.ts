import { expect, test } from "bun:test";
import { DEFAULT_BUILD_TIER, TIERS } from "../builds/lolalytics-page";
import { en } from "./en";
import { es } from "./es";

test.each([...TIERS, DEFAULT_BUILD_TIER])(
    "labels build tier %s in both catalogs",
    (tier) => {
        const key = `analyzer.tier.${tier}` as const;
        expect(en[key]).toBeTruthy();
        expect(es[key]).toBeTruthy();
    },
);
