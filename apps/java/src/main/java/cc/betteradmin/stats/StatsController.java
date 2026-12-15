package cc.betteradmin.stats;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

import cc.betteradmin.api.StatsApi;
import cc.betteradmin.model.StatsOverview200Response;

/** Dashboard 概览统计控制器——实现契约生成的 StatsApi（任意已登录用户可读）。 */
@RestController
public class StatsController implements StatsApi {

	private final StatsService statsService;

	public StatsController(StatsService statsService) {
		this.statsService = statsService;
	}

	@Override
	public ResponseEntity<StatsOverview200Response> statsOverview() {
		return ResponseEntity.ok(new StatsOverview200Response().data(statsService.overview()));
	}
}
