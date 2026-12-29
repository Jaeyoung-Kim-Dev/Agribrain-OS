import {
  PrismaClient,
  EquipmentStatus,
  TaskStatus,
  TaskType,
} from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // 1. Upsert primary farm (Saskatchewan / Alberta border region)
  const farm = await prisma.farm.upsert({
    where: { id: 'farm-prairie-01' },
    update: {},
    create: {
      id: 'farm-prairie-01',
      name: 'Prairie Horizon Ag',
      region: 'Swift Current, SK',
      totalAcres: 4800,
    },
  });

  // 2. Seed 5 agricultural fields matching DuckDB telemetry field codes
  const fieldsData = [
    {
      code: 'FLD-01',
      name: 'North Quarter Canola',
      cropType: 'Canola',
      areaHectares: 320,
      soilType: 'Dark Brown Chernozem',
    },
    {
      code: 'FLD-02',
      name: 'South Creek Wheat',
      cropType: 'Spring Wheat',
      areaHectares: 410,
      soilType: 'Sandy Loam',
    },
    {
      code: 'FLD-03',
      name: 'East Ridge Barley',
      cropType: 'Malt Barley',
      areaHectares: 280,
      soilType: 'Clay Loam',
    },
    {
      code: 'FLD-04',
      name: 'West Valley Lentils',
      cropType: 'Red Lentils',
      areaHectares: 360,
      soilType: 'Silty Loam',
    },
    {
      code: 'FLD-05',
      name: 'Highway 1 Peas',
      cropType: 'Yellow Peas',
      areaHectares: 250,
      soilType: 'Loam',
    },
  ];

  for (const field of fieldsData) {
    await prisma.field.upsert({
      where: { code: field.code },
      update: {},
      create: {
        ...field,
        farmId: farm.id,
      },
    });
  }

  // 3. Seed farm equipment fleet
  const equipmentData = [
    {
      assetCode: 'SPR-101',
      name: 'John Deere R4045 Precision Sprayer',
      type: 'SPRAYER',
      status: EquipmentStatus.AVAILABLE,
    },
    {
      assetCode: 'TRC-202',
      name: 'Case IH Steiger 500 Tractor',
      type: 'TRACTOR',
      status: EquipmentStatus.AVAILABLE,
    },
    {
      assetCode: 'DRN-303',
      name: 'Precision AI Autonomous Scout Drone',
      type: 'DRONE',
      status: EquipmentStatus.IN_USE,
    },
  ];

  for (const eq of equipmentData) {
    await prisma.equipment.upsert({
      where: { assetCode: eq.assetCode },
      update: {},
      create: {
        ...eq,
        farmId: farm.id,
      },
    });
  }

  // 4. Seed baseline operational task
  const field01 = await prisma.field.findUniqueOrThrow({
    where: { code: 'FLD-01' },
  });
  const existingTasks = await prisma.workTask.count();

  if (existingTasks === 0) {
    await prisma.workTask.create({
      data: {
        fieldId: field01.id,
        title: 'Early-season flea beetle scouting pass',
        taskType: TaskType.SCOUTING,
        status: TaskStatus.COMPLETED,
        priority: 'LOW',
        recommendedByAi: false,
        scheduledFor: new Date(Date.now() - 86400 * 1000 * 3),
      },
    });
  }

  console.log(
    'Seed completed: Prairie Horizon Ag, 5 fields, 3 equipment units.',
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
