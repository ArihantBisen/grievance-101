import { PrismaClient, Segment, Role, TicketType } from "@prisma/client";

const prisma = new PrismaClient();

// Placeholder category tree — a small representative slice, NOT the real
// `Updated_categories_for_new_grievance.xlsx` set. Replace via a follow-up
// seed once the real spreadsheet (reduced per the agreed symptom-clubbing
// rules) is available. See Part E step 3 in the build spec.

const ALL_SEGMENTS: Segment[] = ["ON_ROLL", "OFF_ROLL", "HR_PARTNER", "SBI"];

async function main() {
  const [itEscalation, hrEscalation, payrollEscalation] = await Promise.all([
    prisma.escalationContact.create({ data: { email: "it-escalation@sboss.example", level: 1 } }),
    prisma.escalationContact.create({ data: { email: "hr-escalation@sboss.example", level: 1 } }),
    prisma.escalationContact.create({ data: { email: "payroll-escalation@sboss.example", level: 1 } }),
  ]);

  // --- IT department ---
  const itDept = await prisma.department.create({ data: { name: "IT" } });
  const itTeam = await prisma.team.create({ data: { name: "IT Support", departmentId: itDept.id } });
  await prisma.resolver.create({
    data: { name: "IT Resolver 1", email: "it.resolver1@sboss.example", teamId: itTeam.id },
  });

  const accessCategory = await prisma.category.create({
    data: {
      departmentId: itDept.id,
      name: "Access & Systems",
      defaultTatHours: 24,
      escalationContactId: itEscalation.id,
      ticketType: TicketType.GRIEVANCE,
    },
  });
  await prisma.subcategory.createMany({
    data: [
      {
        categoryId: accessCategory.id,
        name: "Password Reset",
        segmentVisibility: ALL_SEGMENTS,
        resolverTeamId: itTeam.id,
      },
      {
        categoryId: accessCategory.id,
        name: "Workline Blocked",
        segmentVisibility: ALL_SEGMENTS,
        resolverTeamId: itTeam.id,
      },
      {
        categoryId: accessCategory.id,
        name: "Workline Activation/Deactivation",
        segmentVisibility: ALL_SEGMENTS,
        resolverTeamId: itTeam.id,
      },
    ],
  });

  const hardwareCategory = await prisma.category.create({
    data: {
      departmentId: itDept.id,
      name: "Hardware",
      defaultTatHours: 48,
      escalationContactId: itEscalation.id,
      ticketType: TicketType.GRIEVANCE,
    },
  });
  await prisma.subcategory.create({
    data: {
      categoryId: hardwareCategory.id,
      name: "Device Not Working",
      segmentVisibility: ALL_SEGMENTS,
      resolverTeamId: itTeam.id,
    },
  });

  // --- HR department ---
  const hrDept = await prisma.department.create({ data: { name: "HR" } });
  const hrTeam = await prisma.team.create({ data: { name: "HR Support", departmentId: hrDept.id } });
  await prisma.resolver.create({
    data: { name: "HR Resolver 1", email: "hr.resolver1@sboss.example", teamId: hrTeam.id },
  });

  const leaveCategory = await prisma.category.create({
    data: {
      departmentId: hrDept.id,
      name: "Leave & Attendance",
      defaultTatHours: 24,
      escalationContactId: hrEscalation.id,
      ticketType: TicketType.GRIEVANCE,
    },
  });
  await prisma.subcategory.createMany({
    data: [
      {
        categoryId: leaveCategory.id,
        name: "Leave Not Reflecting",
        segmentVisibility: ALL_SEGMENTS,
        resolverTeamId: hrTeam.id,
      },
      {
        categoryId: leaveCategory.id,
        name: "Reporting Manager Change",
        segmentVisibility: ALL_SEGMENTS,
        resolverTeamId: hrTeam.id,
        tatHoursOverride: 72,
      },
    ],
  });

  const conductCategory = await prisma.category.create({
    data: {
      departmentId: hrDept.id,
      name: "Workplace Conduct",
      defaultTatHours: 48,
      escalationContactId: hrEscalation.id,
      ticketType: TicketType.GRIEVANCE,
    },
  });
  await prisma.subcategory.create({
    data: {
      categoryId: conductCategory.id,
      name: "Grievance Against Manager",
      segmentVisibility: ALL_SEGMENTS,
      resolverTeamId: hrTeam.id,
    },
  });

  // --- Payroll & Finance department ---
  const payrollDept = await prisma.department.create({ data: { name: "Payroll & Finance" } });
  const payrollTeam = await prisma.team.create({
    data: { name: "Payroll & Finance Team", departmentId: payrollDept.id },
  });
  await prisma.resolver.create({
    data: { name: "Payroll Resolver 1", email: "payroll.resolver1@sboss.example", teamId: payrollTeam.id },
  });

  const salaryCategory = await prisma.category.create({
    data: {
      departmentId: payrollDept.id,
      name: "Salary Discrepancy",
      defaultTatHours: 72,
      escalationContactId: payrollEscalation.id,
      requiresWebForm: true,
      ticketType: TicketType.GRIEVANCE,
    },
  });
  await prisma.subcategory.create({
    data: {
      categoryId: salaryCategory.id,
      name: "Incorrect Deduction",
      segmentVisibility: ALL_SEGMENTS,
      resolverTeamId: payrollTeam.id,
    },
  });

  const reimbursementCategory = await prisma.category.create({
    data: {
      departmentId: payrollDept.id,
      name: "Reimbursement",
      defaultTatHours: 48,
      escalationContactId: payrollEscalation.id,
      ticketType: TicketType.GRIEVANCE,
    },
  });
  await prisma.subcategory.create({
    data: {
      categoryId: reimbursementCategory.id,
      name: "Reimbursement Not Processed",
      segmentVisibility: ALL_SEGMENTS,
      resolverTeamId: payrollTeam.id,
    },
  });

  // --- Field Operations Support department — TM/CM REQUEST category set (ADR-007) ---
  // Deliberately separate, lighter tree — does not reuse the FOS-level grievance categories above.
  const fieldOpsDept = await prisma.department.create({ data: { name: "Field Operations Support" } });
  const fieldOpsTeam = await prisma.team.create({
    data: { name: "Field Ops Support", departmentId: fieldOpsDept.id },
  });
  await prisma.resolver.create({
    data: { name: "Field Ops Resolver 1", email: "fieldops.resolver1@sboss.example", teamId: fieldOpsTeam.id },
  });

  const sanctionCategory = await prisma.category.create({
    data: {
      departmentId: fieldOpsDept.id,
      name: "Sanction Status",
      defaultTatHours: 24,
      ticketType: TicketType.REQUEST,
    },
  });
  await prisma.subcategory.create({
    data: {
      categoryId: sanctionCategory.id,
      name: "Sanction Status Check",
      segmentVisibility: ALL_SEGMENTS,
      resolverTeamId: fieldOpsTeam.id,
    },
  });

  const mappingCategory = await prisma.category.create({
    data: {
      departmentId: fieldOpsDept.id,
      name: "Mapping Updates",
      defaultTatHours: 48,
      ticketType: TicketType.REQUEST,
    },
  });
  await prisma.subcategory.create({
    data: {
      categoryId: mappingCategory.id,
      name: "Branch Mapping Update",
      segmentVisibility: ALL_SEGMENTS,
      resolverTeamId: fieldOpsTeam.id,
    },
  });

  const paymentStatusCategory = await prisma.category.create({
    data: {
      departmentId: fieldOpsDept.id,
      name: "Payment Status",
      defaultTatHours: 24,
      ticketType: TicketType.REQUEST,
    },
  });
  await prisma.subcategory.create({
    data: {
      categoryId: paymentStatusCategory.id,
      name: "Payment Status Check",
      segmentVisibility: ALL_SEGMENTS,
      resolverTeamId: fieldOpsTeam.id,
    },
  });

  // --- Test identities (stand-ins for Workline sync, which is out of scope for this pass) ---
  const now = new Date();
  await prisma.identity.createMany({
    data: [
      {
        externalId: "WL-0001",
        phoneNumber: "+919800000001",
        name: "Asha Rao",
        segment: Segment.ON_ROLL,
        role: Role.FOS,
        department: "Sales",
        sourceUpdatedAt: now,
        lastSyncedAt: now,
      },
      {
        externalId: "WL-0002",
        phoneNumber: "+919800000002",
        name: "Vikram Shetty",
        segment: Segment.OFF_ROLL,
        role: Role.TM,
        department: "Field Operations",
        sourceUpdatedAt: now,
        lastSyncedAt: now,
      },
      {
        externalId: "WL-0003",
        phoneNumber: "+919800000003",
        name: "Neha Iyer",
        segment: Segment.SBI,
        role: Role.CM,
        department: "Field Operations",
        sourceUpdatedAt: now,
        lastSyncedAt: now,
      },
      {
        externalId: "WL-0004",
        phoneNumber: "+919800000004",
        name: "Ramesh Pillai",
        segment: Segment.HR_PARTNER,
        role: Role.OTHER,
        vendor: "Vendor Co A",
        sourceUpdatedAt: now,
        lastSyncedAt: now,
      },
    ],
  });

  console.log("Seed complete.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
