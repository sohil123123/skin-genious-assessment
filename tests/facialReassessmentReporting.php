<?php
// Isolated SQLite contracts. No application database or production configuration is loaded.
namespace {
    $backendRoot = dirname(__DIR__, 2).'/skin-genious-crm-and-api';
    require $backendRoot.'/vendor/autoload.php';
    $sourceRoot = $argv[1] ?? $backendRoot;
}
namespace App\Models {
    class Assessment extends \Illuminate\Database\Eloquent\Model {
        protected $guarded = [];
        protected $casts = ['diagnosis' => 'array'];
        public function getMedia($collection) { return collect(); }
    }
    class TreatmentSession extends \Illuminate\Database\Eloquent\Model {
        protected $guarded = [];
        protected $casts = ['post_diagnosis' => 'array'];
        public function getMedia($collection) { return collect(); }
    }
}
namespace {
    use App\Services\FacialReassessmentReporting as Reporting;
    use App\Services\ReportAssetHelper as Assets;
    use App\Models\Assessment;
    use App\Models\TreatmentSession;
    $container = new \Illuminate\Foundation\Application($backendRoot);
    \Illuminate\Container\Container::setInstance($container);
    \Illuminate\Support\Facades\Facade::setFacadeApplication($container);
    $translator = new \Illuminate\Translation\Translator(new \Illuminate\Translation\ArrayLoader, 'en');
    $container->instance('validator', new \Illuminate\Validation\Factory($translator, $container));
    $db = new \Illuminate\Database\Capsule\Manager($container);
    $db->addConnection(['driver'=>'sqlite','database'=>':memory:']);
    $db->setAsGlobal(); $db->bootEloquent();
    $db->schema()->create('treatment_sessions', function ($t) {
        $t->id(); $t->integer('assessment_id'); $t->integer('session_number'); $t->json('post_diagnosis')->nullable(); $t->timestamps();
    });
    require $backendRoot.'/app/Services/SebumBalanceReporting.php';
    require $sourceRoot.'/app/Services/FacialReassessmentReporting.php';
    require $sourceRoot.'/app/Services/ReportAssetHelper.php';
    require $sourceRoot.'/app/Services/ReportPdfCache.php';
    function check($ok, $message) { if (!$ok) throw new \RuntimeException($message); }
    $baseline = ['diagnosis_report' => ['skin_hydration' => ['score_or_label'=>54, 'score_polarity'=>'higher_is_better']]];
    $rows = ['skin_hydration_score'=>['before_treatment_score_or_label'=>4, 'post_treatment_score_or_label'=>63, 'score_polarity'=>'higher_is_better']];
    $result = Reporting::rows($rows, $baseline);
    check($result['skin_hydration_score']['before_treatment_score_or_label'] === 54, 'Baseline alias not resolved');
    check($result['skin_hydration_score']['result'] === 'improved', 'Improvement lost');
    check($rows['skin_hydration_score']['before_treatment_score_or_label'] === 4, 'Stored engine data mutated');
    $prior = ['reassessment'=>['skin_hydration_score'=>['post_treatment_score_or_label'=>65, 'score_polarity'=>'higher_is_better']]];
    $result = Reporting::rows($rows, $prior);
    check($result['skin_hydration_score']['before_treatment_score_or_label'] === 65, 'Previous session not used');
    check($result['skin_hydration_score']['post_treatment_score_or_label'] === 65 && $result['skin_hydration_score']['result'] === 'stable', 'Treatment-day stable policy disagrees with screen');
    $savedPreviousComparison = ['skin_hydration_score'=>[
        'before_treatment_score_or_label'=>65, 'post_treatment_score_or_label'=>65, 'score_polarity'=>'higher_is_better',
        '_facial_score_display'=>['raw'=>['before_treatment_score_or_label'=>65,'post_treatment_score_or_label'=>62,'score_polarity'=>'higher_is_better']],
    ]];
    $rebased = Reporting::rows($savedPreviousComparison, $baseline);
    check($rebased['skin_hydration_score']['before_treatment_score_or_label'] === 54 && $rebased['skin_hydration_score']['post_treatment_score_or_label'] === 62, 'Saved previous-session comparison was not rebased to baseline');
    $severity = Reporting::rows(['visual_acne_grading'=>['post_treatment_score_or_label'=>13.45,'score_polarity'=>'higher_is_worse']], ['diagnosis_report'=>['visual_acne_grading'=>['score_or_label'=>15,'score_polarity'=>'higher_is_worse']]]);
    check($severity['visual_acne_grading']['before_treatment_score_or_label'] === 86 && $severity['visual_acne_grading']['post_treatment_score_or_label'] === 88, 'Raw polarity projection incorrect');
    $sebum = Reporting::rows(['skin_sebum_content'=>['before_treatment_score_or_label'=>3,'post_treatment_score_or_label'=>40]], ['reassessment'=>['skin_sebum_content'=>['post_treatment_score_or_label'=>25, 'target_score'=>50]]]);
    check($sebum['skin_sebum_content']['before_treatment_score_or_label'] === 25 && $sebum['skin_sebum_content']['result'] === 'improved', 'Sebum previous-session target comparison incorrect');
    $bad = [];
    foreach (['skin_hydration','skin_luminosity_glow_index','visual_acne_grading','lip_pigmentation','jawline_sagging'] as $key) $bad[$key] = ['before_treatment_score_or_label'=>3,'post_treatment_score_or_label'=>4];
    try { Reporting::rows($bad, $baseline); throw new \RuntimeException('Mixed-scale report was accepted'); }
    catch (\Illuminate\Validation\ValidationException $e) { check(isset($e->errors()['reassessment']), 'Missing reprocessing error'); }
    $record = new Assessment(['id'=>10, 'diagnosis'=>$baseline]);
    $priorSession = TreatmentSession::create(['assessment_id'=>10, 'session_number'=>1, 'post_diagnosis'=>$prior]);
    $current = TreatmentSession::create(['assessment_id'=>10, 'session_number'=>3]);
    TreatmentSession::create(['assessment_id'=>10, 'session_number'=>2, 'post_diagnosis'=>[]]);
    TreatmentSession::create(['assessment_id'=>10, 'session_number'=>4, 'post_diagnosis'=>$prior]);
    TreatmentSession::create(['assessment_id'=>11, 'session_number'=>2, 'post_diagnosis'=>$prior]);
    check(Assets::reassessmentReference($record, $current) === null, 'Default reassessment must use baseline');
    check(Assets::reassessmentReference($record, $current, 'previous')->id === $priorSession->id, 'Explicit previous-session lookup failed');
    check(Assets::reassessmentRows($record, $rows, $current)['skin_hydration_score']['before_treatment_score_or_label'] === 54, 'Default later reassessment did not use baseline');
    check(Assets::reassessmentRows($record, $rows, $current, 'previous')['skin_hydration_score']['before_treatment_score_or_label'] === 65, 'Previous-session PDF selection ignored');
    check(Assets::reassessmentReference($record, $current, 'baseline') === null, 'Explicit baseline selection ignored');
    check(Assets::reassessmentReference($record, $priorSession) === null, 'First session must use baseline');
    $record->setRelation('user', null);
    $previousPath = \App\Services\ReportPdfCache::path('reassessment-previous', $record, $current);
    $baselinePath = \App\Services\ReportPdfCache::path('reassessment', $record, $current);
    check($previousPath !== $baselinePath, 'Baseline and previous reports share a cache entry');
    $priorSession->update(['post_diagnosis'=>['reassessment'=>['skin_hydration_score'=>['post_treatment_score_or_label'=>70]]]]);
    check(\App\Services\ReportPdfCache::path('reassessment-previous', $record, $current) !== $previousPath, 'Previous-session update did not invalidate the PDF cache');
    check(\App\Services\ReportPdfCache::path('reassessment', $record, $current) === $baselinePath, 'An unrelated previous-session change invalidated the baseline PDF');
    echo "PASS: baseline, previous session, aliases, raw polarity, stable policy, sebum, mixed-scale rejection, SQLite reference selection, separate PDF caches, and reference invalidation.\n";
}
