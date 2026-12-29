"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.operationsRoutes = void 0;
const client_1 = require("@prisma/client");
const zod_1 = require("zod");
const operationsRoutes = async (fastify) => {
    // GET /api/v1/ops/overview
    fastify.get('/ops/overview', async (_request, reply) => {
        const [farm, fields, equipment, tasks] = await Promise.all([
            fastify.prisma.farm.findFirst(),
            fastify.prisma.field.findMany({ orderBy: { code: 'asc' } }),
            fastify.prisma.equipment.findMany({ orderBy: { assetCode: 'asc' } }),
            fastify.prisma.workTask.findMany({
                include: {
                    field: { select: { code: true, name: true, cropType: true } },
                    equipment: { select: { assetCode: true, name: true, status: true } },
                },
                orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
            }),
        ]);
        return reply.send({ farm, fields, equipment, tasks });
    });
    // PATCH /api/v1/ops/tasks/:id/decision (Human-in-the-Loop approval gate)
    fastify.patch('/ops/tasks/:id/decision', async (request, reply) => {
        const paramsSchema = zod_1.z.object({ id: zod_1.z.string().min(1) });
        const bodySchema = zod_1.z.object({
            decision: zod_1.z.enum(['APPROVE', 'REJECT']),
        });
        const parsedParams = paramsSchema.safeParse(request.params);
        const parsedBody = bodySchema.safeParse(request.body);
        if (!parsedParams.success || !parsedBody.success) {
            return reply
                .status(400)
                .send({ message: 'Invalid task ID or decision payload.' });
        }
        const { id } = parsedParams.data;
        const { decision } = parsedBody.data;
        const existing = await fastify.prisma.workTask.findUnique({
            where: { id },
        });
        if (!existing) {
            return reply.status(404).send({ message: 'WorkTask not found.' });
        }
        const nextStatus = decision === 'APPROVE' ? client_1.TaskStatus.SCHEDULED : client_1.TaskStatus.REJECTED;
        const updatedTask = await fastify.prisma.$transaction(async (tx) => {
            const task = await tx.workTask.update({
                where: { id },
                data: { status: nextStatus },
                include: {
                    field: { select: { code: true, name: true, cropType: true } },
                    equipment: { select: { assetCode: true, name: true, status: true } },
                },
            });
            // Mark assigned equipment as IN_USE when an operator approves the task
            if (decision === 'APPROVE' && task.equipmentId) {
                await tx.equipment.update({
                    where: { id: task.equipmentId },
                    data: { status: 'IN_USE' },
                });
            }
            return task;
        });
        return reply.send({
            message: `Task ${decision === 'APPROVE' ? 'approved and scheduled' : 'rejected'}.`,
            task: updatedTask,
        });
    });
};
exports.operationsRoutes = operationsRoutes;
//# sourceMappingURL=operations.js.map