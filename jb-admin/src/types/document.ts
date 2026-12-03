export default interface Document {
    _id?: string
    __v?: number
    createdBy?: string | null | object
    updatedBy?: string | null | object
    createdAt?: string
    updatedAt?: string
    deleteAt?: string
    delete?: boolean
}

export interface Attachment {
  uuid: string;
  name?: string;
  url: string;
  createdAt: string;
  creatorId: string;
  creatorName: string;
  creatorUsername: string;
}
export interface Task extends Document {
  id?: number;
  uuid?: string;
  title: string;
  type: 'delivery' | 'return';
  status: 'drafting' | 'approved' | 'processing' | 'completed';
  description: string;
  attachments: Attachment[];
  additionalData?: {
    [key: string]: any;
  };
}

export interface Customer extends Document {
  id?: number;
  uuid?: string;
  title: string;
  shortTitle: string;
  location: string;
  address: string;
  mailingAddress: string;
  zipCode: string;
  logisticsAddress: string;
  contact: string;
  phone: string;
  fax: string;
  email: string;
  status: 'active' | 'inactive';
}

export interface Account extends Document {
  id?: number;
  username: string;
  name: string;
  loginIp: string;
  loginAt: string;
  roles: string[];
  status: 'active' | 'inactive';
}

export interface Log extends Document {
  user: string | object;
  action: string;
  model: string;
  modelId: string;
  modelName: string;
  title: string;
  content: string;
  query: any;
  body: any;
  data: Array<any>;
}