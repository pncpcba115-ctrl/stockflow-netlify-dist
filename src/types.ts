export type Role = 'Admin' | 'Supervisor' | 'User'
export type MaterialStatus = 'New' | 'Open' | 'Using' | 'Finished'

export interface Profile {
  id: string
  firstName: string
  lastName: string
  department: string
  username: string
  role: Role
  canDelete: boolean
  active: boolean
}

export interface Material {
  id: string
  receivedDate: string
  internalPartNumber: string
  manufacturingPartNumber: string
  manufacturer: string
  quantity: number
  lotCode: string
  dateCode: string
  expiryDate: string
  storageLocation: string
  miscInfo: string
  receiver: string
  status: MaterialStatus
  createdAt: string
}

export type Page = 'dashboard' | 'receive' | 'search' | 'users'
