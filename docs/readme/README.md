# README banner

The banner at the top of the [README](../../README.md) is the signal field of fnyx-group.org, with the flust logo in the middle. [`scripts/build-banner.ts`](../../scripts/build-banner.ts) draws it. It writes two files. `banner.svg` has the moving lights. `banner-still.svg` has no movement. GitHub shows it when reduced motion is requested.

The shapes of the logo come from [`assets/brand/flust_logo_pour-fond-sombre.svg`](../../assets/brand/flust_logo_pour-fond-sombre.svg). The banner holds no text and needs no font. To draw it again, run this command from the root of the repository.

    node scripts/build-banner.ts

A test fails when the committed files no longer match the script.
