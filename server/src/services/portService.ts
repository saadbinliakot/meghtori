import Port from '../models/Port';
import Route from '../models/Route';

export async function searchPorts(q: string, fromCode?: string) {
  let allowedIds: unknown[] | null = null;

  if (fromCode) {
    const fromPort = await Port.findOne({ code: fromCode.toUpperCase() });
    if (!fromPort) return [];
    const routes = await Route.find({ fromPort: fromPort._id, active: true }).select('toPort');
    allowedIds = routes.map(r => r.toPort);
  }

  const filter: Record<string, unknown> = {};
  if (allowedIds) {
    filter['_id'] = { $in: allowedIds };
  }
  if (q && q.trim().length > 0) {
    const regex = new RegExp(q.trim(), 'i');
    filter['$or'] = [{ name: regex }, { nameBn: regex }, { code: regex }];
  }

  return Port.find(filter).limit(10);
}

export async function findRoute(from: string, to: string) {
  // from/to are port codes
  const fromPort = await Port.findOne({ code: from.toUpperCase() });
  const toPort = await Port.findOne({ code: to.toUpperCase() });
  if (!fromPort || !toPort) throw Object.assign(new Error('Port not found'), { status: 404, code: 'PORT_NOT_FOUND' });

  const route = await Route.findOne({ fromPort: fromPort._id, toPort: toPort._id, active: true })
    .populate('fromPort', 'code name nameBn lat lon')
    .populate('toPort', 'code name nameBn lat lon');

  if (!route) throw Object.assign(new Error('No route found'), { status: 404, code: 'ROUTE_NOT_FOUND' });
  return route;
}

export async function listAllRoutes() {
  return Route.find({ active: true })
    .populate('fromPort', 'code name nameBn lat lon')
    .populate('toPort', 'code name nameBn lat lon');
}
