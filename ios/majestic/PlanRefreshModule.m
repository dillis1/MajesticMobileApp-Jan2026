#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

@interface RCT_EXTERN_MODULE(PlanRefreshModule, RCTEventEmitter)

RCT_EXTERN_METHOD(tryBeginPlanRefresh:(NSString *)source callback:(RCTResponseSenderBlock)callback)
RCT_EXTERN_METHOD(endPlanRefresh:(BOOL)success runId:(NSString *)runId)
RCT_EXTERN_METHOD(schedulePlanRefresh)
RCT_EXTERN_METHOD(markPlanDirty)
RCT_EXTERN_METHOD(registerPlanObserversIfNeeded)

@end
