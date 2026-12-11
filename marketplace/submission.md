# Marketplace submission kit

Requirements map: <https://docs.elgato.com/guidelines/stream deck/plugins/> and
<https://docs.elgato.com/guidelines/products/>.

`node tools/marketplace/check marketplace.mjs` re checks the machine verifiable rows.

## Compatibility

| Field | Value |
|     |     |
| Stream Deck | 7.1 or later |
| Windows | 10 or 11, 64 bit |
| macOS | 13 Ventura or later |
| HyperDeck | Ethernet protocol on TCP 9993 |

## Package

Built by `release.yml` on a `v0.3.0.0` tag: `bin/plugin.exe`, a universal `bin/plugin`, and the
property inspector, packed with `streamdeck pack`.

DRM is applied when Maker Console processes the upload, not when packing, so the uploaded file is
plain. After uploading, open **Versions** → the new version → download the DRM protected build and
install it once on both platforms before publishing.

## Listing media

| Slot | File |
|     |     |
| App icon 288×288 | `marketplace/app icon 288.png` |
| Thumbnail 1920×960 | `marketplace/thumbnail 1920x960.png` |
| Gallery 1 | `marketplace/gallery 1 transport 1920x960.png` |
| Gallery 2 | `marketplace/gallery 2 dials 1920x960.png` |
| Gallery 3 | `marketplace/gallery 3 functions 1920x960.png` |

## Fields

  Name — `HyperDeck Remote`
  Price — free, or one that matches any other storefront
  Tags — Stream Deck, Windows, macOS, Stream Deck XL, Stream Deck +, video, recording
  Additional links — repository and issue tracker

## Open items

- 49 actions are visible. The 2–30 range is a **Recommendation** in the guidelines' "Grouping" section ("you should aim to…"), and the same section prefers splitting an action into smaller ones, so each HyperDeck command keeps its own action instead of 19 being folded into Raw.
- A demo video may be requested because the plugin depends on external hardware.
- The macOS binary is unsigned; sign and notarize it in the `package` job if Gatekeeper blocks the
  DRM protected build.
