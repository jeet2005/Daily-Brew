function isOfferActive(offer, now = new Date()) {
  const time = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const start = new Date(offer.startsAt).getTime();
  const end = new Date(offer.endsAt).getTime();
  return Number.isFinite(time) && Number.isFinite(start) && Number.isFinite(end) && start <= time && time < end;
}
module.exports={isOfferActive};
