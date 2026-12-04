# Sock preview: what must stay true

Use this checklist on every change to the Sock Studio knitted preview. A better heel is not a pass if the cuff, stripes, or another part of the sock regresses.

## Shape and stitch layout

- [ ] Show a sock lying flat, viewed from the side. Keep the cuff top flat, the heel rounded, the toe tapered and rounded, and the lighting even enough to read the knit texture. Avoid a projected foot or deep wraparound shading.
- [ ] Respect leg length, foot length, and gauge independently. An ankle sock and a tall sock should look different. At the same finished size, a finer gauge should have more, smaller stitches than a coarser gauge. The straight foot should not be noticeably thinner than the leg at the same stitch count.
- [ ] Check a narrow 56-stitch sock with a 24 cm foot. The flat lay can give close-fitting socks a little visual width in both panels, but toe rounds should only move the colourwork boundary, and the preview must never change the chart or pattern measurements.
- [ ] Show actual alternating knit columns and recessed purl bumps in both 1×1 and 2×2 ribbing. Keep cuff length and colour independent of heel and toe colours.
- [ ] Keep two distinct knit directions inside the short-row heel: steeper upper stitches, shallower lower stitches, meeting stitch-for-stitch along the turn line. The diagonal runs from the rounded outer bend to the exact point where the upper and lower heel colour boundaries meet, not partway along either edge. No rings, pasted swatch, or compressed bands of texture.
- [ ] Along the upper edge of the heel, the last leg course runs alongside the heel. Along the lower edge, the first foot course runs alongside it before turning toward the toe. The two courses open around the heel pocket and come back together smoothly at the instep. A stripe should not look abruptly cut off against the heel.
- [ ] Keep the chart registered one-to-one through the instep. The curve should be local and gradual. Straight shaft and foot rows stay straight; at the bend, measure widths across the stripe, not vertically in the image. Reject sharp Vs, a pinched middle stripe, or sudden changes from long thin checks to normal squares.
- [ ] At the toe, the colourwork boundary bows gently back toward the foot. The last few chart rows follow the same curve and relax into the straight foot; don't clip a straight stripe with a curved mask. Keep the toe outline and decrease schedule unchanged.
- [ ] Apply the same geometry to chart colours and knit loops. Do not fix one striped design with an overlay, by moving or recolouring chart cells, or by introducing an uncharted transition band.
- [ ] Short-row and planned afterthought share the flat-lay preview, but retain separate instructions. Existing flap-and-gusset charts retain their saved construction and preview; new socks still offer short-row or afterthought only.

## Review before calling a change ready

1. Compare with the annotated sock (black guide lines above and below the heel), the green pumpkin-heel close-up (two stitch directions), and the orange-and-yellow flat-lay photo (stripes alongside both heel edges).
2. Render the same physical size at a coarse and a finer gauge. Compare plain light yarn, alternating rounds, two-stitch checks, and an asymmetric repeat in both versions. Include a contrast heel close-up and compare both cuff styles if touched. Spot-check an ankle-length style and a different foot length when geometry changes.
3. Use a diagnostic chart marking the last leg and first foot rows in distinct colours to check the join. Then review regular stripes at more than one phase or stripe width. The diagnostic is not a special rendering mode.
4. Compare against the last accepted preview and ask for an independent visual check against the whole list, not just the newest correction. Run the sock and garment tests, lint, and type checking.

The preview is an approximation of flattened knit fabric, not a test of fit or a replacement for a swatch. See [the renderer](../lib/garment-photo.ts), [the flat-lay stitch mapping](../lib/sock-flat-lay.ts), and [the mapping tests](../lib/sock-flat-lay.test.ts).
