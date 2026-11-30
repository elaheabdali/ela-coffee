-- The two brands share flavour slugs ("original" exists for both
-- ela and midori), so slug alone cannot be unique. Uniqueness is
-- per brand instead.

DROP INDEX "Drink_slug_key";

CREATE UNIQUE INDEX "Drink_brand_slug_key" ON "Drink"("brand", "slug");
