import { Request, Response } from "express";
import service from "./team.service";
class TeamController {
  async create(req: Request, res: Response) {
    return res.status(201).json({
      success: true,
      data: await service.create(req.user?.userId as string),
    });
  }
  async mine(req: Request, res: Response) {
    return res.json({
      success: true,
      data: await service.mine(req.user?.userId as string),
    });
  }
  async byId(req: Request, res: Response) {
    return res.json({
      success: true,
      data: await service.byId(
        req.user?.userId as string,
        String(req.params.teamId),
      ),
    });
  }
  async available(req: Request, res: Response) {
    return res.json({
      success: true,
      data: await service.available(req.user?.userId as string),
    });
  }
  async request(req: Request, res: Response) {
    return res.status(201).json({
      success: true,
      data: await service.request(
        req.user?.userId as string,
        String(req.params.teamId),
        req.body?.studentId,
      ),
    });
  }
  async requests(req: Request, res: Response) {
    return res.json({
      success: true,
      data: await service.teamRequests(
        req.user?.userId as string,
        String(req.params.teamId),
      ),
    });
  }
  async received(req: Request, res: Response) {
    return res.json({
      success: true,
      data: await service.received(req.user?.userId as string),
    });
  }
  async accept(req: Request, res: Response) {
    return res.json({
      success: true,
      data: await service.accept(
        req.user?.userId as string,
        String(req.params.requestId),
      ),
    });
  }
  async reject(req: Request, res: Response) {
    return res.json({
      success: true,
      data: await service.reject(
        req.user?.userId as string,
        String(req.params.requestId),
      ),
    });
  }
  async cancel(req: Request, res: Response) {
    return res.json({
      success: true,
      data: await service.cancel(
        req.user?.userId as string,
        String(req.params.requestId),
      ),
    });
  }
  async dismiss(req: Request, res: Response) {
    return res.json({
      success: true,
      data: await service.dismiss(
        req.user?.userId as string,
        String(req.params.teamId),
      ),
    });
  }
  async complete(req: Request, res: Response) {
    return res.json({
      success: true,
      data: await service.complete(
        req.user?.userId as string,
        String(req.params.teamId),
      ),
    });
  }
}
export = new TeamController();
