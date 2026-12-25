import { resetAndSeedStore } from './db.ts';

const seeded = resetAndSeedStore();
console.log(
  `Seeded Cova store: ${seeded.users.length} users, ${seeded.listings.length} listings, ${seeded.bookings.length} bookings, ${seeded.invoices.length} invoices, ${seeded.messages.length} messages.`
);
console.log('Demo accounts:');
console.log('  Admin    -> admin@cova.example / CovaAdmin!2026');
console.log('  Customer -> maya.patel@cova.example / CovaDemo!2026');
console.log('  Provider -> elena.roberts@cova.example / CovaHost!2026');
console.log('  Provider -> marcus.chen@cova.example / CovaHost!2026');
