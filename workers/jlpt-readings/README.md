# Shared JLPT readings

This read-only Worker serves bounded MP3 slices of existing objects in
`jlpt-morioki-audio`. The player requests `/v1/<clip-sha256>.mp3`. The Worker
reads the full allowed slice, verifies its SHA-256 and then applies the
browser range relative to the clip. Keep the original recordings and packs.

The initial table uses the JLPT V3.2.1 catalogue at commit
`90b057cd348c625b73889efc2e83f63cbb3a3872`. Its root SHA-256 is
`23ac1547a00ff293df719c32f56947ea118a3d0729c5d7afe0ef1596e15fe4cb`.
There are 1,749 different readings shared with Daily and N1. No audio files
are copied. Each immutable clip key maps to a pack SHA-256, offset and length.

To extend the allowlist, pin and rehash the JLPT root and each referenced
shard. Match the whole UTF-8 reading via SHA-256 of `reading\n` plus kana,
without fuzzy matching. Verify speaker, model, speed, intonation, MP3 profile,
range bounds, public bytes and decoded duration before adding a binding.
Daily maps the original MP3 digest to the kana, clip digest, byte count and
duration in seconds. N1 also pins its clip ID. Additions to this Worker must
go live before enabling new browser mappings. Run the repository unit tests
and verify the Worker on the full allowlist. A changed original uses its own
URL until reviewed again. Both clients fall back to that URL on failure.
