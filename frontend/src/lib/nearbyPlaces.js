// The server used to make up placeholder landmarks ("Historic Metro Station", "Royal Museum"...) for
// locations it didn't know. They are not real places, so they are never shown to hosts or guests.
const GENERATED_ADJECTIVES = ['Scenic', 'Historic', 'Central', 'Popular', 'Famous', 'Golden', 'Royal', 'Sunset'];
const GENERATED_NOUNS = ['Park', 'Marketplace', 'View Point', 'Lake Promenade', 'Museum', 'Heritage Site', 'Metro Station', 'Shopping Plaza'];
const GENERATED_NAME = new RegExp(`^(${GENERATED_ADJECTIVES.join('|')}) (${GENERATED_NOUNS.join('|')})$`, 'i');

export const realNearbyPlaces = (places) => (
  Array.isArray(places) ? places.filter((place) => place && !GENERATED_NAME.test(String(place).trim())) : []
);
