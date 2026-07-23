import type { Material, Profile } from '../types'

export const demoUser: Profile = {
  id: 'user-admin-1', firstName: 'Alex', lastName: 'Morgan', department: 'Warehouse',
  username: 'alex.morgan', role: 'Admin', canDelete: true, active: true,
}

export const demoUsers: Profile[] = [
  demoUser,
  { id: 'user-2', firstName: 'Maya', lastName: 'Patel', department: 'SMT', username: 'maya.patel', role: 'Supervisor', canDelete: true, active: true },
  { id: 'user-3', firstName: 'Daniel', lastName: 'Kim', department: 'Quality', username: 'daniel.kim', role: 'User', canDelete: false, active: true },
  { id: 'user-4', firstName: 'Nina', lastName: 'Lewis', department: 'Production', username: 'nina.lewis', role: 'User', canDelete: false, active: true },
]

const iso = (daysAgo: number) => {
  const d = new Date(); d.setDate(d.getDate() - daysAgo); return d.toISOString().slice(0, 10)
}

export const demoMaterials: Material[] = [
  { id: 'm-101', receivedDate: iso(1), internalPartNumber: 'CHM-00142', manufacturingPartNumber: 'SAC305-T3-500G', manufacturer: 'Indium Corp.', quantity: 20, lotCode: 'IN-2407-A', dateCode: '2026-W28', expiryDate: '2027-01-18', storageLocation: 'Cold Room · C-02', miscInfo: 'Refrigerate at 2–8°C', receiver: 'Alex Morgan', status: 'New', createdAt: iso(1) },
  { id: 'm-102', receivedDate: iso(8), internalPartNumber: 'CHM-00142', manufacturingPartNumber: 'SAC305-T3-500G', manufacturer: 'Indium Corp.', quantity: 20, lotCode: 'IN-2406-C', dateCode: '2026-W27', expiryDate: '2026-12-30', storageLocation: 'Cold Room · C-02', miscInfo: 'Opened 07/18', receiver: 'Maya Patel', status: 'Using', createdAt: iso(8) },
  { id: 'm-103', receivedDate: iso(15), internalPartNumber: 'CHM-00142', manufacturingPartNumber: 'SAC305-T3-500G', manufacturer: 'Indium Corp.', quantity: 20, lotCode: 'IN-2405-D', dateCode: '2026-W25', expiryDate: '2026-12-12', storageLocation: 'Cold Room · C-03', miscInfo: '', receiver: 'Nina Lewis', status: 'Open', createdAt: iso(15) },
  { id: 'm-104', receivedDate: iso(26), internalPartNumber: 'CHM-00142', manufacturingPartNumber: 'SAC305-T3-500G', manufacturer: 'Indium Corp.', quantity: 20, lotCode: 'IN-2404-B', dateCode: '2026-W23', expiryDate: '2026-11-20', storageLocation: 'Cold Room · C-03', miscInfo: 'Used on Job 48102', receiver: 'Alex Morgan', status: 'Finished', createdAt: iso(26) },
  { id: 'm-105', receivedDate: iso(31), internalPartNumber: 'CHM-00142', manufacturingPartNumber: 'SAC305-T3-500G', manufacturer: 'Indium Corp.', quantity: 20, lotCode: 'IN-2403-F', dateCode: '2026-W21', expiryDate: '2026-10-18', storageLocation: 'Cold Room · C-01', miscInfo: 'Used on Job 48071', receiver: 'Daniel Kim', status: 'Finished', createdAt: iso(31) },
  { id: 'm-201', receivedDate: iso(2), internalPartNumber: 'CHM-00308', manufacturingPartNumber: 'NC-SMQ92J', manufacturer: 'Indium Corp.', quantity: 12, lotCode: 'FLX-0720-A', dateCode: '2026-W29', expiryDate: '2027-04-02', storageLocation: 'Chemical Store · A-12', miscInfo: 'No-clean tacky flux', receiver: 'Alex Morgan', status: 'New', createdAt: iso(2) },
  { id: 'm-301', receivedDate: iso(4), internalPartNumber: 'ADH-00077', manufacturingPartNumber: 'DP-420-GRY', manufacturer: '3M', quantity: 8, lotCode: '3M-88420', dateCode: '2026-06', expiryDate: '2027-02-14', storageLocation: 'Chemical Store · B-04', miscInfo: 'Dual cartridge', receiver: 'Maya Patel', status: 'Open', createdAt: iso(4) },
  { id: 'm-401', receivedDate: iso(6), internalPartNumber: 'CLN-00019', manufacturingPartNumber: 'IPA-99-1GAL', manufacturer: 'MG Chemicals', quantity: 24, lotCode: 'MG-62041', dateCode: '2026-06', expiryDate: '2028-06-01', storageLocation: 'Flammable Cabinet · F-01', miscInfo: '99.9% isopropyl alcohol', receiver: 'Nina Lewis', status: 'Using', createdAt: iso(6) },
  { id: 'm-501', receivedDate: iso(12), internalPartNumber: 'MSK-00031', manufacturingPartNumber: '5413-1IN', manufacturer: '3M', quantity: 30, lotCode: '3M-5413-26', dateCode: '2026-W23', expiryDate: '2028-01-10', storageLocation: 'Dry Store · D-08', miscInfo: 'Polyimide tape', receiver: 'Daniel Kim', status: 'New', createdAt: iso(12) },
]
