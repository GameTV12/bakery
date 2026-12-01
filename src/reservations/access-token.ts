const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Is this text shaped like an access token? Anything else cannot belong to a Reservation. */
export const isAccessToken = (text: string) => UUID.test(text);
