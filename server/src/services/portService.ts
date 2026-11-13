import Port from '../models/Port';
import Route from '../models/Route';

export async function searchPorts(q: string) {
  if (!q || q.trim().length < 1) return Port.find().limit(10);
  const regex = new RegExp(q, 'i');
  return Port.find({ $or: [{ name: regex }, { nameBn: regex }, { code: regex }] }).limit(10);
}

export async function findRoute(from: string, to: string) {
  // from/to are port codes
  const fromPort = await Port.findOne({ code: from.toUpperCase() });
  const toPort = await Port.findOne({ code: to.toUpperCase() });
  if (!fromPort || !toPort) throw Object.assign(new Error('Port not found'), { status: 404, code: 'PORT_NOT_FOUND' });

  const route = await Route.findOne({ fromPort: fromPort._id, toPort: toPort._id, active: true })
    .populate('fromPort', 'code name lat lon')
    .populate('toPort', 'code name lat lon');

  if (!route) throw Object.assign(new Error('No route found'), { status: 404, code: 'ROUTE_NOT_FOUND' });
  return route;
}
