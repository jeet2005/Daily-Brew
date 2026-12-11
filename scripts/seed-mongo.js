require('../src/local-env');
const {connectMongo,seedMongo,closeMongo}=require('../src/mongo');
(async()=>{if(!await connectMongo())throw new Error('MongoDB is not reachable; verify your Atlas MONGODB_URI, database user, IP access list, and network connection.');const result=await seedMongo();console.log(`Seeded ${result.orders} orders and ${result.tickets} tickets.`);await closeMongo()})().catch(error=>{console.error(error.message);process.exitCode=1});
