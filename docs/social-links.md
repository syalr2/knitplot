# Exact proposed social links

Prepared locally; no profile, post, ad or production setting was changed.

Two custom-event properties provide the breakdown: **channel** encodes platform and medium; **creative** is a reviewed label.

| Channel    | Platform  | Medium         |
| ---------- | --------- | -------------- |
| ig_organic | Instagram | organic_social |
| ig_paid    | Instagram | paid_social    |
| fb_organic | Facebook  | organic_social |
| fb_paid    | Facebook  | paid_social    |

## Current proposed destinations

| Link code                  | channel    | creative        | Exact destination                                                                                                  |
| -------------------------- | ---------- | --------------- | ------------------------------------------------------------------------------------------------------------------ |
| ig_organic_profile         | ig_organic | profile         | https://knitplot.art/?utm_source=instagram&utm_medium=organic_social&utm_campaign=profile&utm_content=profile      |
| ig_organic_star_sweater_v1 | ig_organic | star_sweater_v1 | https://knitplot.art/?utm_source=instagram&utm_medium=organic_social&utm_campaign=star_sweater&utm_content=reel_v1 |
| ig_organic_dutch_bunny_v4  | ig_organic | dutch_bunny_v4  | https://knitplot.art/?utm_source=instagram&utm_medium=organic_social&utm_campaign=dutch_bunny&utm_content=reel_v4  |
| ig_paid_star_sweater_v1    | ig_paid    | star_sweater_v1 | https://knitplot.art/?utm_source=instagram&utm_medium=paid_social&utm_campaign=star_sweater&utm_content=reel_v1    |
| ig_paid_dutch_bunny_v4     | ig_paid    | dutch_bunny_v4  | https://knitplot.art/?utm_source=instagram&utm_medium=paid_social&utm_campaign=dutch_bunny&utm_content=reel_v4     |
| fb_organic_profile         | fb_organic | profile         | https://knitplot.art/?utm_source=facebook&utm_medium=organic_social&utm_campaign=profile&utm_content=profile       |
| fb_organic_star_sweater_v1 | fb_organic | star_sweater_v1 | https://knitplot.art/?utm_source=facebook&utm_medium=organic_social&utm_campaign=star_sweater&utm_content=reel_v1  |
| fb_organic_dutch_bunny_v4  | fb_organic | dutch_bunny_v4  | https://knitplot.art/?utm_source=facebook&utm_medium=organic_social&utm_campaign=dutch_bunny&utm_content=reel_v4   |
| fb_paid_star_sweater_v1    | fb_paid    | star_sweater_v1 | https://knitplot.art/?utm_source=facebook&utm_medium=paid_social&utm_campaign=star_sweater&utm_content=reel_v1     |
| fb_paid_dutch_bunny_v4     | fb_paid    | dutch_bunny_v4  | https://knitplot.art/?utm_source=facebook&utm_medium=paid_social&utm_campaign=dutch_bunny&utm_content=reel_v4      |

The Instagram profile website field uses **ig_organic_profile**; the Facebook profile/page website field uses **fb_organic_profile**. The generic profile link records creative **profile** and cannot identify which post prompted that visit. Use a creative-specific destination only where that exact link is attached to that creative; don't assign all shared profile clicks to the latest Reel.

**star_sweater_v1** identifies the first star-sweater campaign. **dutch_bunny_v4** is a proposed destination for the new, still-unfinished white-first drawing draft; it is not evidence that the creative or an ad has been published.

## Older paid links

The four combinations of instagram/facebook + paid_social + star_sweater/dutch_bunny with **no utm_content** remain supported as **star_sweater_unspecified** or **dutch_bunny_unspecified**. Missing creative information is not relabelled as the current version. These compatibility forms are not the recommended links for a new creative.

Unknown/duplicate/missing tags are rejected. Raw click IDs such as fbclid can coexist in the browser URL but are neither persisted in the attribution marker nor included in analytics URLs or event properties.

The existing Instagram and Facebook referrer counts are an untagged historical baseline. They do not establish chart edits, signup completion, paid traffic, or a specific creative, and this implementation does not backfill them.
