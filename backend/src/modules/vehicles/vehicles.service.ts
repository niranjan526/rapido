import { storageService } from '../../config/storage.js';
import { getPrisma } from '../../db/prisma.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors.js';

export const vehiclesService = {
  async listDriverVehicles(driverId: string) {
    const links = await getPrisma().driverVehicle.findMany({
      where: { driverId },
      include: { vehicle: true },
      orderBy: { assignedAt: 'desc' },
    });
    const services = await getPrisma().driverService.findMany({
      where: { driverId },
    });
    return {
      vehicles: links.map((l) => ({
        ...l.vehicle,
        isPrimary: l.isPrimary,
        isActiveAssignment: l.isActive,
        assignedAt: l.assignedAt,
      })),
      services,
    };
  },

  async addOrAssignVehicle(
    driverId: string,
    input: {
      vehicleCategory: string;
      make: string;
      model: string;
      plateNumber: string;
      color: string;
      manufactureYear: number;
      seatingCapacity?: string;
      operatingZone?: string;
      insurancePolicy?: string;
      insuranceValidUntil?: string;
      permitNumber?: string;
      permitValidUntil?: string;
    }
  ) {
    const existingPlate = await getPrisma().vehicle.findUnique({
      where: { plateNumber: input.plateNumber },
      include: { driverVehicles: true },
    });
    if (
      existingPlate &&
      existingPlate.driverVehicles.some((dv) => dv.driverId !== driverId && dv.isActive)
    ) {
      throw new ConflictError('A vehicle with this registration plate is already assigned to another driver.');
    }

    return getPrisma().$transaction(async (tx) => {
      await tx.driverVehicle.updateMany({
        where: { driverId, isActive: true },
        data: { isActive: false, isPrimary: false, unassignedAt: new Date() },
      });

      const vehicleData = {
        vehicleCategory: input.vehicleCategory,
        make: input.make,
        model: input.model,
        plateNumber: input.plateNumber,
        color: input.color,
        manufactureYear: input.manufactureYear,
        seatingCapacity: input.seatingCapacity ?? '1 Pillion',
        operatingZone: input.operatingZone ?? 'Hitech City Hub',
        insurancePolicy: input.insurancePolicy ?? null,
        insuranceValidUntil: input.insuranceValidUntil
          ? new Date(input.insuranceValidUntil)
          : null,
        permitNumber: input.permitNumber ?? null,
        permitValidUntil: input.permitValidUntil ? new Date(input.permitValidUntil) : null,
      };

      const vehicle = existingPlate
        ? await tx.vehicle.update({
            where: { id: existingPlate.id },
            data: { ...vehicleData, approvalStatus: 'pending_review' },
          })
        : await tx.vehicle.create({
            data: { ...vehicleData, approvalStatus: 'pending_review' },
          });

      await tx.driverVehicle.upsert({
        where: { driverId_vehicleId: { driverId, vehicleId: vehicle.id } },
        update: { isActive: true, isPrimary: true, unassignedAt: null },
        create: { driverId, vehicleId: vehicle.id, isActive: true, isPrimary: true },
      });

      return vehicle;
    });
  },

  async updateVehicle(
    driverId: string,
    vehicleId: string,
    patch: Partial<{
      vehicleCategory: string;
      make: string;
      model: string;
      plateNumber: string;
      color: string;
      manufactureYear: number;
      seatingCapacity: string;
      operatingZone: string;
      insurancePolicy: string;
      insuranceValidUntil: string;
      permitNumber: string;
      permitValidUntil: string;
    }>
  ) {
    const link = await getPrisma().driverVehicle.findFirst({
      where: { driverId, vehicleId },
      include: { vehicle: true },
    });
    if (!link) throw new NotFoundError('Assigned vehicle not found.');

    return getPrisma().vehicle.update({
      where: { id: vehicleId },
      data: {
        ...(patch.vehicleCategory ? { vehicleCategory: patch.vehicleCategory } : {}),
        ...(patch.make ? { make: patch.make } : {}),
        ...(patch.model ? { model: patch.model } : {}),
        ...(patch.plateNumber ? { plateNumber: patch.plateNumber } : {}),
        ...(patch.color ? { color: patch.color } : {}),
        ...(patch.manufactureYear ? { manufactureYear: patch.manufactureYear } : {}),
        ...(patch.seatingCapacity ? { seatingCapacity: patch.seatingCapacity } : {}),
        ...(patch.operatingZone ? { operatingZone: patch.operatingZone } : {}),
        ...(patch.insurancePolicy ? { insurancePolicy: patch.insurancePolicy } : {}),
        ...(patch.insuranceValidUntil
          ? { insuranceValidUntil: new Date(patch.insuranceValidUntil) }
          : {}),
        ...(patch.permitNumber ? { permitNumber: patch.permitNumber } : {}),
        ...(patch.permitValidUntil ? { permitValidUntil: new Date(patch.permitValidUntil) } : {}),
      },
    });
  },

  async uploadVehicleImages(
    driverId: string,
    vehicleId: string,
    files: Record<string, Express.Multer.File[]>
  ) {
    const link = await getPrisma().driverVehicle.findFirst({
      where: { driverId, vehicleId },
      include: { vehicle: true },
    });
    if (!link) throw new NotFoundError('Assigned vehicle not found.');

    const existingImages =
      (link.vehicle.imagesJson as Record<string, string> | null) ?? {};
    const nextImages: Record<string, string> = { ...existingImages };

    for (const slot of ['frontView', 'sideView', 'rearView'] as const) {
      const f = files[slot]?.[0];
      if (f) {
        const stored = await storageService.saveUploadedFile(
          f,
          `drivers/${driverId}/vehicles/${vehicleId}`
        );
        nextImages[slot] = stored.url;
      }
    }

    return getPrisma().vehicle.update({
      where: { id: vehicleId },
      data: { imagesJson: nextImages },
    });
  },

  async updateDriverServices(driverId: string, toggles: Record<string, boolean>) {
    const existing = await getPrisma().driverService.findMany({
      where: { driverId },
    });

    for (const [serviceKey, enabled] of Object.entries(toggles)) {
      const target = existing.find((s) => s.serviceKey === serviceKey);
      if (!target) continue;
      if (target.locked) {
        throw new ForbiddenError(
          `Service '${target.name}' is locked until RC & vehicle upgrade verification is approved.`
        );
      }
      await getPrisma().driverService.update({
        where: { id: target.id },
        data: { enabled },
      });
    }

    return getPrisma().driverService.findMany({ where: { driverId } });
  },
};
