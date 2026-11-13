import Ticket from '../models/Ticket';
import Trip from '../models/Trip';
import Booking from '../models/Booking';
import QRCode from 'qrcode';
import PDFDocument from 'pdfkit';
import '../models/Operator'; // register Operator model for Trip.populate('operatorId')
import '../models/Vessel'; // register Vessel model for Trip.populate('vesselId')
import '../models/Route'; // register Route model for Trip.populate('routeId')
import ical from 'ical-generator';
import { Response } from 'express';

async function getTicketWithDetails(ticketId: string, userId: string, role: string) {
  const ticket = await Ticket.findById(ticketId).populate('tripId').populate('bookingId');
  if (!ticket) throw Object.assign(new Error('Ticket not found'), { status: 404, code: 'NOT_FOUND' });
  if (role !== 'admin' && ticket.userId.toString() !== userId) {
    throw Object.assign(new Error('Forbidden'), { status: 403, code: 'FORBIDDEN' });
  }
  return ticket;
}

export async function getTicket(ticketId: string, userId: string, role: string) {
  const ticket = await getTicketWithDetails(ticketId, userId, role);
  const trip = await Trip.findById(ticket.tripId)
    .populate('routeId', 'routeId')
    .populate('operatorId', 'companyName verified')
    .populate('vesselId', 'name');

  const booking = await Booking.findById(ticket.bookingId);

  return {
    ticketNo: ticket.ticketNo,
    seat: ticket.seat,
    route: (trip?.routeId as unknown as { routeId: string })?.routeId,
    boardingTime: trip ? new Date(trip.departureTime.getTime() - 45 * 60000).toISOString() : null,
    departs: trip?.departureTime ?? null,
    arrives: trip?.arrivalTime ?? null,
    operator: (trip?.operatorId as unknown as { companyName: string })?.companyName,
    vessel: (trip?.vesselId as unknown as { name: string })?.name,
    guarantee: booking?.includesGuarantee ?? false,
    status: ticket.status,
    qrToken: ticket.qrToken,
  };
}

export async function getTicketQR(ticketId: string, userId: string, role: string, res: Response) {
  const ticket = await getTicketWithDetails(ticketId, userId, role);
  const qrBuffer = await QRCode.toBuffer(ticket.qrToken, { type: 'png', width: 300 });
  res.setHeader('Content-Type', 'image/png');
  res.send(qrBuffer);
}

export async function getTicketPDF(ticketId: string, userId: string, role: string, res: Response) {
  const data = await getTicket(ticketId, userId, role);
  const doc = new PDFDocument({ size: 'A6', margin: 30 });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="ticket-${data.ticketNo}.pdf"`);
  doc.pipe(res);

  doc.fontSize(18).font('Helvetica-Bold').text('Meghtori', { align: 'center' });
  doc.moveDown(0.5);
  doc.fontSize(14).font('Helvetica').text(`Ticket No: ${data.ticketNo}`, { align: 'center' });
  doc.moveDown();
  doc.fontSize(10)
    .text(`Route: ${data.route ?? 'N/A'}`)
    .text(`Seat: ${data.seat}`)
    .text(`Operator: ${data.operator ?? 'N/A'}`)
    .text(`Vessel: ${data.vessel ?? 'N/A'}`)
    .text(`Departs: ${data.departs ? new Date(data.departs).toLocaleString('en-BD', { timeZone: 'Asia/Dhaka' }) : 'N/A'}`)
    .text(`Arrives: ${data.arrives ? new Date(data.arrives).toLocaleString('en-BD', { timeZone: 'Asia/Dhaka' }) : 'N/A'}`)
    .text(`Storm Guarantee: ${data.guarantee ? 'Yes' : 'No'}`)
    .text(`Status: ${data.status}`);

  doc.end();
}

export async function getCalendarICS(bookingId: string, userId: string, role: string, res: Response) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw Object.assign(new Error('Booking not found'), { status: 404, code: 'NOT_FOUND' });
  if (role !== 'admin' && booking.userId.toString() !== userId) {
    throw Object.assign(new Error('Forbidden'), { status: 403, code: 'FORBIDDEN' });
  }

  const trip = await Trip.findById(booking.tripId)
    .populate('routeId', 'routeId')
    .populate('operatorId', 'companyName');

  const cal = ical({ name: 'Meghtori Trip' });
  cal.createEvent({
    start: trip?.departureTime ?? new Date(),
    end: trip?.arrivalTime ?? new Date(),
    summary: 'Meghtori - Boat Trip',
    description: `Route: ${(trip?.routeId as unknown as { routeId: string })?.routeId ?? 'N/A'}\nSeats: ${booking.seats.join(', ')}`,
    location: 'Bangladesh waterway',
  });

  res.setHeader('Content-Type', 'text/calendar');
  res.setHeader('Content-Disposition', `attachment; filename="trip-${bookingId}.ics"`);
  res.send(cal.toString());
}
