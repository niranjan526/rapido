import { SUPPORTED_SERVICES } from '../../config/catalog.js';
import { storageService } from '../../config/storage.js';
import { getPrisma } from '../../db/prisma.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { ConflictError, NotFoundError } from '../../utils/errors.js';
import { recalculateProfileCompletion } from '../profile/profile.service.js';

export async function listDriverVehicles(userId: string) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({
    where: { userId },
    include: {
      vehicles: { include: { vehicle: true }, orderBy: { assignedAt: 'desc' } },
      services: { orderBy: { serviceCode: 'asc' } },
    },
  });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }

  return {
    vehicles: driver.vehicles.map((dv) => ({
      ...dv.vehicle,
      isPrimary: dv.isPrimary,
      assignedAtIso: dv.assignedAt.toISOString(),
    })),
    services: driver.services.length > 0 ? driver.services : SUPPORTED_SERVICES,
  };
}

export async function addDriverVehicle(
  userId: string,
  input: {
    registrationNumber?: string;
    plateNumber?: string;
    vehicleCategory?: string;
    category?: string;
    brand?: string;
    make?: string;
    model: string;
    color?: string;
    manufactureYear?: number;
    year?: number;
    insurancePolicyNo?: string;
    insuranceExpiry?: string;
    permitNumber?: string;
    permitExpiry?: string;
  }
) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({ where: { userId } });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }

  const rawReg = (input.registrationNumber ?? input.plateNumber ?? '').trim();
  const normalizedReg = rawReg.toUpperCase().replace(/\s+/g, ' ');
  const resolvedCategory = input.vehicleCategory ?? input.category ?? 'bike';
  const resolvedBrand = input.brand ?? input.make ?? 'Unknown';
  const resolvedYear = input.manufactureYear ?? input.year ?? null;

  const existingVehicle = await prisma.vehicle.findUnique({
    where: { registrationNumber: normalizedReg },
    include: { drivers: true },
  });

  if (existingVehicle && existingVehicle.drivers.some((d) => d.driverId !== driver.id)) {
    throw new ConflictError(
      `Vehicle ${normalizedReg} is already assigned to another Captain.`
    );
  }

  const vehicle = await prisma.$transaction(async (tx) => {
    await tx.driverVehicle.updateMany({
      where: { driverId: driver.id },
      data: { isPrimary: false },
    });

    const veh =
      existingVehicle ??
      (await tx.vehicle.create({
        data: {
          id: generatePrefixedId('VEH'),
          registrationNumber: normalizedReg,
          vehicleCategory: resolvedCategory,
          brand: resolvedBrand,
          model: input.model,
          color: input.color ?? null,
          manufactureYear: resolvedYear,
          insurancePolicyNo: input.insurancePolicyNo ?? null,
          insuranceExpiry: input.insuranceExpiry ? new Date(input.insuranceExpiry) : null,
          permitNumber: input.permitNumber ?? null,
          permitExpiry: input.permitExpiry ? new Date(input.permitExpiry) : null,
          approvalStatus: 'pending_review',
        },
      }));

    await tx.driverVehicle.upsert({
      where: { driverId_vehicleId: { driverId: driver.id, vehicleId: veh.id } },
      update: { isPrimary: true },
      create: {
        id: generatePrefixedId('DV'),
        driverId: driver.id,
        vehicleId: veh.id,
        isPrimary: true,
      },
    });

    return veh;
  });

  await recalculateProfileCompletion(driver.id);
  return { ...vehicle, isPrimary: true };
}

export async function updateDriverVehicle(
  userId: string,
  vehicleId: string,
  input: Record<string, unknown>
) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({ where: { userId } });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }

  const link = await prisma.driverVehicle.findUnique({
    where: { driverId_vehicleId: { driverId: driver.id, vehicleId } },
  });
  if (!link) {
    throw new NotFoundError('Assigned vehicle not found.');
  }

  const updated = await prisma.vehicle.update({
    where: { id: vehicleId },
    data: {
      ...(typeof input.brand === 'string' ? { brand: input.brand } : {}),
      ...(typeof input.model === 'string' ? { model: input.model } : {}),
      ...(typeof input.color === 'string' ? { color: input.color } : {}),
      ...(typeof input.vehicleCategory === 'string'
        ? { vehicleCategory: input.vehicleCategory }
        : {}),
      ...(typeof input.manufactureYear === 'number'
        ? { manufactureYear: input.manufactureYear }
        : {}),
      ...(typeof input.insurancePolicyNo === 'string'
        ? { insurancePolicyNo: input.insurancePolicyNo }
        : {}),
      ...(typeof input.insuranceExpiry === 'string'
        ? { insuranceExpiry: new Date(input.insuranceExpiry) }
        : {}),
      ...(typeof input.permitNumber === 'string'
        ? { permitNumber: input.permitNumber }
        : {}),
      ...(typeof input.permitExpiry === 'string'
        ? { permitExpiry: new Date(input.permitExpiry) }
        : {}),
    },
  });

  return updated;
}

export async function uploadVehicleDocument(
  userId: string,
  vehicleId: string,
  docKind: 'rc' | 'insurance' | 'permit',
  file: Express.Multer.File
) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({ where: { userId } });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }

  const link = await prisma.driverVehicle.findUnique({
    where: { driverId_vehicleId: { driverId: driver.id, vehicleId } },
  });
  if (!link) {
    throw new NotFoundError('Vehicle assignment not found.');
  }

  const stored = await storageService.saveBuffer({
    folder: `vehicles/${driver.id}`,
    originalName: file.originalname,
    mimeType: file.mimetype,
    buffer: file.buffer,
  });

  const dataField =
    docKind === 'insurance'
      ? { insuranceDocUrl: stored.publicUrl }
      : docKind === 'permit'
        ? { permitDocUrl: stored.publicUrl }
        : { rcDocumentUrl: stored.publicUrl };

  const updated = await prisma.vehicle.update({
    where: { id: vehicleId },
    data: dataField,
  });

  return updated;
}

export async function uploadVehicleImages(
  userId: string,
  vehicleId: string,
  files: Record<string, Express.Multer.File[]>
) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({ where: { userId } });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }

  const link = await prisma.driverVehicle.findUnique({
    where: { driverId_vehicleId: { driverId: driver.id, vehicleId } },
  });
  if (!link) {
    throw new NotFoundError('Vehicle assignment not found.');
  }

  const uploadedUrls: Record<string, string> = {};
  for (const slot of ['frontView', 'sideView', 'rearView', 'file'] as const) {
    const file = files?.[slot]?.[0];
    if (!file) continue;
    const saved = await storageService.saveBuffer({
      folder: `vehicles/${driver.id}/${vehicleId}`,
      originalName: file.originalname,
      mimeType: file.mimetype,
      buffer: file.buffer,
    });
    uploadedUrls[slot] = saved.publicUrl;
  }

  const photoUpdate: {
    frontImageUrl?: string;
    sideImageUrl?: string;
    rearImageUrl?: string;
  } = {};
  if (uploadedUrls.frontView) photoUpdate.frontImageUrl = uploadedUrls.frontView;
  if (uploadedUrls.sideView) photoUpdate.sideImageUrl = uploadedUrls.sideView;
  if (uploadedUrls.rearView) photoUpdate.rearImageUrl = uploadedUrls.rearView;

  if (Object.keys(photoUpdate).length > 0) {
    await prisma.vehicle.update({
      where: { id: vehicleId },
      data: photoUpdate,
    });
  }

  return {
    vehicleId,
    uploaded: uploadedUrls,
  };
}

export async function updateDriverServices(
  userId: string,
  services: Array<{ serviceCode: string; isEnabled: boolean }>
) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({ where: { userId } });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }

  for (const item of services) {
    const meta = SUPPORTED_SERVICES.find((s) => s.code === item.serviceCode);
    await prisma.driverService.upsert({
      where: { driverId_serviceCode: { driverId: driver.id, serviceCode: item.serviceCode } },
      update: { isEnabled: item.isEnabled },
      create: {
        id: `dsvc-${driver.id}-${item.serviceCode}`,
        driverId: driver.id,
        serviceCode: item.serviceCode,
        label: meta?.label ?? item.serviceCode,
        isEnabled: item.isEnabled,
      },
    });
  }

  const updatedList = await prisma.driverService.findMany({
    where: { driverId: driver.id },
    orderBy: { serviceCode: 'asc' },
  });
  return { services: updatedList };
}
