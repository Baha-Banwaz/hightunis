import { test } from "node:test";
import assert from "node:assert/strict";
import { quietDayPhotos, stayGallery } from "./plan-photos.ts";

const cupid = (name: string) => `https://static.cupid.travel/hotels/${name}`;

test("a stay's gallery: the main photo first, each picture once", () => {
  assert.deepEqual(
    stayGallery({ photo: cupid("cover.jpg"), photos: [cupid("cover.webp"), cupid("pool.jpg"), cupid("room.jpg?w=800"), cupid("room.jpg")] }),
    [cupid("cover.jpg"), cupid("pool.jpg"), cupid("room.jpg?w=800")],
  );
  assert.deepEqual(stayGallery({ photo: null, photos: [cupid("pool.jpg")] }), [cupid("pool.jpg")], "no main photo: the gallery alone");
  assert.deepEqual(stayGallery({ photo: cupid("cover.jpg") }), [cupid("cover.jpg")], "plans saved before galleries");
  assert.deepEqual(stayGallery({ photo: null }), []);
});

test("quiet days go through each stay's gallery in turn, then start again", () => {
  const next = quietDayPhotos();
  const alhambra = { ref: "hotel:a", photo: cupid("a0.jpg"), photos: [cupid("a1.jpg"), cupid("a2.jpg")] };
  const dar = { ref: "hotel:d", photo: cupid("d0.jpg") };
  assert.deepEqual(
    [next(alhambra), next(alhambra), next(dar), next(alhambra), next(alhambra), next(dar)],
    [cupid("a0.jpg"), cupid("a1.jpg"), cupid("d0.jpg"), cupid("a2.jpg"), cupid("a0.jpg"), cupid("d0.jpg")],
  );
  assert.equal(next({ ref: "stay:x", photo: null }), null, "no photo at all: the card's own fallback");
});
